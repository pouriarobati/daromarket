import { ajv, spec, refs, proof, canonicalResponse, type JsonSchema } from './commerce-contract.js';
import { publicTrafficRateLimitPolicy } from './public-rate-limit-policy.js';
import type { FastifyInstance } from 'fastify';
import type { BackendConfig } from '../config/environment.js';
import type { SecurityConfig } from '../config/security.js';
import { DomainError, requireVersion } from '../foundation/domain-error.js';
import { appendEvent, audit, type Schemas } from '../foundation/records.js';
import { canonicalJson, idempotent } from '../foundation/idempotency.js';
import { cursorCodec } from '../foundation/cursor.js';
import {
  readTransaction,
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../foundation/transaction.js';
import {
  identityApplication,
  authorize,
  rateLimit,
  type StaffContext,
} from '../modules/identity/application.js';
import * as catalog from '../modules/catalog/application.js';
import * as shippingWeight from '../modules/catalog/shipping-weights.js';
import * as catalogQuality from '../modules/catalog/quality.js';
import * as catalogPresentation from '../modules/catalog/presentation.js';
import { affectedProducts, adminProductIds } from '../modules/catalog/reads.js';
import * as taxonomy from '../modules/taxonomy/application.js';
import { validPublicMediaProfile } from '../modules/media/delivery-profile.js';
import * as pricing from '../modules/pricing/application.js';
import * as promotion from '../modules/promotion/application.js';
import * as inventory from '../modules/inventory/application.js';
import * as seo from '../modules/seo/application.js';
import * as seoHealth from '../modules/seo/health.js';
import * as productMedia from '../modules/catalog/media.js';
import {
  mediaApplication,
  authorizeUpload,
  getMedia,
  mediaViews,
  retireMedia,
  lockAsset,
  requestReprocess,
  requireReady,
} from '../modules/media/application.js';
import { lockDiscovery, publicProductChanged, refreshProduct } from '../workflows/publication.js';
import * as storefront from '../workflows/storefront.js';
import * as operations from '../modules/operations/application.js';
import * as reconciliation from '../modules/operations/reconciliation.js';
import * as adminAccess from '../modules/identity/admin-access.js';
import * as reporting from '../modules/reporting/application.js';
import * as checkoutFunnelReporting from '../modules/reporting/checkout-funnel.js';
import * as merchandising from '../modules/merchandising/application.js';
import * as merchandisingRules from '../modules/merchandising/rules.js';
import * as dataExchange from '../modules/data-exchange/application.js';
import * as order from '../modules/order/application.js';
import * as notification from '../modules/notification/application.js';
import * as smsManagement from '../modules/notification/sms-management.js';
import { queueControlledTestSms } from '../modules/notification/sms-outbox.js';
import * as smsProvider from '../modules/notification/kavenegar-templates.js';
import * as customer from '../modules/customer/application.js';
import * as payment from '../modules/payment/application.js';
import { readPaymentRecovery } from '../modules/payment/recovery-routes.js';
import * as cart from '../modules/cart/application.js';
import * as checkout from '../modules/checkout/application.js';
import * as checkoutPolicy from '../modules/cart/policy.js';
import * as runtimeConfiguration from '../modules/configuration/vault.js';
import { configField } from '../modules/configuration/catalog.js';
import * as shipping from '../modules/shipping/application.js';
import { TapinClient } from '../modules/shipping/tapin.js';
import * as search from '../modules/search/application.js';
import * as analyticsRum from '../modules/analytics/rum.js';
import * as errorMonitoring from '../modules/analytics/error-monitoring.js';
import { recordCustomerSignupAttribution } from '../modules/analytics/signup-attribution.js';
import * as featureFlags from '../modules/feature-flags/application.js';
import * as featureFlagExperiment from '../modules/feature-flags/experiment.js';
import * as categoryRanking from '../modules/catalog/ranking.js';
import * as reviews from '../modules/reviews/application.js';
import * as content from '../modules/content/application.js';
import * as contentWorkflow from '../workflows/content.js';
import * as customerAuth from '../modules/customer-auth/application.js';
import * as wishlist from '../modules/wishlist/application.js';
import * as backInStock from '../modules/back-in-stock/application.js';
import * as geo from '../modules/geo/application.js';
import { deliverCustomerOtp } from '../modules/customer-auth/delivery.js';
import { executeCartMutation } from './cart-mutations.js';
import { executeStorefrontTelemetry } from './storefront-telemetry.js';

interface Result {
  body: unknown;
  ownerVersion?: string;
}
export function registerCommerce(
  instance: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
) {
  const identity = identityApplication(db, security);
  const media = mediaApplication(db, config.storage, security);
  const tapin =
    config.tapin.enabled && config.tapin.authorization && config.tapin.shopId
      ? new TapinClient({
          baseUrl: config.tapin.baseUrl,
          v4BaseUrl: config.tapin.v4BaseUrl,
          publicBaseUrl: config.tapin.publicBaseUrl,
          authorization: config.tapin.authorization,
          shopId: config.tapin.shopId,
          timeoutMs: config.tapin.timeoutMs,
        })
      : null;
  async function dispatch(
    tx: TransactionContext,
    context: StaffContext,
    op: string,
    id: string,
    usageId: string,
    expected: string | undefined,
    body: unknown,
    query: Record<string, unknown>,
  ): Promise<Result> {
    const actor = context.actor;
    const input = <K extends keyof Schemas>(_schema: K) => body as Schemas[K];
    const cursor = () =>
      cursorCodec(
        security.key,
        context.principalId +
          ':' +
          op +
          ':' +
          id +
          ':' +
          JSON.stringify(
            Object.fromEntries(
              Object.entries(query)
                .filter(([key]) => key !== 'cursor')
                .sort(([a], [b]) => a.localeCompare(b)),
            ),
          ),
      );
    if (
      op.startsWith('admin.product') ||
      op.startsWith('admin.sku') ||
      op.startsWith('admin.brand') ||
      op.startsWith('admin.category') ||
      op.startsWith('admin.seo') ||
      op.startsWith('admin.dataExchange')
    )
      await lockDiscovery(tx);
    const changed = async (productId: string, fields: string[], validate = true) =>
      publicProductChanged(tx, actor, productId, security.mediaOrigin, fields, validate);
    switch (op) {
      case 'admin.systemConfig.list':
        return { body: await runtimeConfiguration.configurationView(tx) };
      case 'admin.systemConfig.replace': {
        const field = configField(id);
        if (field?.kind === 'secret')
          await rateLimit(db, security.key, 'config.secret.staff', context.principalId, 10);
        const change = input('SystemConfigurationReplace');
        return {
          body: await runtimeConfiguration.replaceConfiguration(
            tx,
            actor,
            id,
            expected,
            change.value,
            change.reason,
            context.proofStrength,
            context.capabilities,
          ),
        };
      }
      case 'admin.checkout.policy.get':
        return { body: await checkoutPolicy.getCheckoutPolicy(tx) };
      case 'admin.checkout.policy.update':
        return {
          body: await checkoutPolicy.updateCheckoutPolicy(
            tx,
            actor,
            expected,
            input('CheckoutPolicyWrite'),
          ),
        };
      case 'admin.content.article.list': {
        const codec = cursor();
        const listed = await content.listArticles(tx, query, codec.decode(query['cursor']));
        return {
          body: {
            items: listed.items,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
          },
        };
      }
      case 'admin.content.article.get':
        return { body: await content.getArticle(tx, id) };
      case 'admin.content.article.create':
        return { body: await content.createArticle(tx, actor, input('ArticleWrite')) };
      case 'admin.content.article.update':
        return {
          body: await content.updateArticle(tx, actor, id, expected, input('ArticleWrite')),
        };
      case 'admin.content.article.publish':
        return {
          body: await content.publishArticle(
            tx,
            actor,
            id,
            expected,
            input('ArticlePublishCommand'),
          ),
        };
      case 'admin.content.article.archive':
        return {
          body: await content.archiveArticle(
            tx,
            actor,
            id,
            expected,
            input('ArticleArchiveCommand'),
          ),
        };
      case 'admin.content.category.list':
        return { body: await content.listCategories(tx) };
      case 'admin.content.category.create':
        return {
          body: await content.createCategory(tx, actor, input('ContentTaxonomyWrite')),
        };
      case 'admin.content.category.update':
        return {
          body: await content.updateCategory(
            tx,
            actor,
            id,
            expected,
            input('ContentTaxonomyWrite'),
          ),
        };
      case 'admin.content.tag.list':
        return { body: await content.listTags(tx) };
      case 'admin.content.tag.create':
        return { body: await content.createTag(tx, actor, input('ContentTaxonomyWrite')) };
      case 'admin.content.tag.update':
        return {
          body: await content.updateTag(tx, actor, id, expected, input('ContentTaxonomyWrite')),
        };
      case 'admin.content.author.list':
        return { body: await content.listAuthors(tx) };
      case 'admin.content.author.create':
        return { body: await content.createAuthor(tx, actor, input('ContentAuthorWrite')) };
      case 'admin.content.author.update':
        return {
          body: await content.updateAuthor(tx, actor, id, expected, input('ContentAuthorWrite')),
        };
      case 'admin.review.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const reviewStatus = typeof query['status'] === 'string' ? query['status'] : '';
        const productId = typeof query['productId'] === 'string' ? query['productId'] : '';
        const rating = typeof query['rating'] === 'number' ? query['rating'] : 0;
        const sourceKind = typeof query['sourceKind'] === 'string' ? query['sourceKind'] : '';
        const codec = cursorCodec(
          security.key,
          context.principalId +
            ':admin.review.list:' +
            reviewStatus +
            ':' +
            productId +
            ':' +
            rating +
            ':' +
            sourceKind +
            ':' +
            limit,
        );
        const listed = await reviews.listReviews(tx, query, codec.decode(query['cursor']));
        return {
          body: {
            items: listed.items,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
            pendingCount: listed.pendingCount,
          },
        };
      }
      case 'admin.review.get':
        return { body: await reviews.getReview(tx, id) };
      case 'admin.review.moderate':
        return {
          body: await reviews.moderateReview(
            tx,
            actor,
            id,
            expected,
            input('AdminReviewModeration'),
          ),
        };
      case 'admin.review.reply.create':
        return {
          body: await reviews.createStaffReply(tx, actor, id, input('AdminReviewReplyCreate')),
        };
      case 'admin.category-ranking.status':
        return { body: await categoryRanking.status(tx, id) };
      case 'admin.category-ranking.create':
        return {
          body: await categoryRanking.createRevision(tx, actor, id, input('CategoryRankingCreate')),
        };
      case 'admin.category-ranking.activate':
        return {
          body: await categoryRanking.activateRevision(
            tx,
            actor,
            id,
            input('CategoryRankingActivate'),
          ),
        };
      case 'admin.merchandising-rules.status': {
        const scopeType = query['scopeType'];
        if (scopeType !== 'category' && scopeType !== 'product_collection')
          throw new DomainError('ValidationError');
        return { body: await merchandisingRules.status(tx, scopeType, id) };
      }
      case 'admin.merchandising-rules.create':
        return {
          body: await merchandisingRules.createRevision(
            tx,
            actor,
            input('MerchandisingRuleCreate'),
          ),
        };
      case 'admin.merchandising-rules.activate':
        return {
          body: await merchandisingRules.activateRevision(
            tx,
            actor,
            id,
            input('MerchandisingRuleActivate'),
          ),
        };
      case 'admin.feature-flag.list':
        return { body: await featureFlags.listFlags(tx) };
      case 'admin.feature-flag.get':
        return { body: await featureFlags.getFlag(tx, id) };
      case 'admin.feature-flag.create':
        return { body: await featureFlags.createFlag(tx, actor, input('FeatureFlagCreate')) };
      case 'admin.feature-flag.update':
        return {
          body: await featureFlags.updateFlag(tx, actor, id, expected, input('FeatureFlagUpdate')),
        };
      case 'admin.feature-flag.kill-switch':
        return {
          body: await featureFlags.setOperationalKillSwitch(
            tx,
            actor,
            id,
            expected,
            input('OperationalKillSwitchWrite'),
          ),
        };
      case 'admin.feature-flag.experiment.get':
        return { body: await featureFlagExperiment.experimentState(tx, id) };
      case 'admin.feature-flag.experiment.create':
        return {
          body: await featureFlagExperiment.createExperiment(
            tx,
            actor,
            id,
            expected,
            input('FeatureFlagExperimentCreate'),
          ),
        };
      case 'admin.feature-flag.experiment.activate':
        return {
          body: await featureFlagExperiment.activateExperiment(tx, actor, id, expected),
        };
      case 'admin.feature-flag.experiment.close':
        return {
          body: await featureFlagExperiment.closeExperiment(tx, actor, id, expected),
        };
      case 'admin.feature-flag.experiment.report':
        return { body: await featureFlagExperiment.experimentReport(tx, id) };
      case 'admin.payment.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const codec = cursorCodec(
          security.key,
          context.principalId + ':admin.payment.list:' + limit,
        );
        const listed = await payment.listPayments(tx, query, codec.decode(query['cursor']));
        return {
          body: {
            items: listed.items,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
          },
        };
      }
      case 'admin.payment.get':
        return { body: await payment.getPayment(tx, id) };
      case 'admin.customer.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
        const status = typeof query['status'] === 'string' ? query['status'] : '';
        const piiAllowed = context.capabilities.includes('customer.pii.read');
        const codec = cursorCodec(
          security.key,
          context.principalId +
            ':admin.customer.list:' +
            q +
            ':' +
            status +
            ':' +
            limit +
            ':' +
            String(piiAllowed),
        );
        const listed = await customer.listCustomers(
          tx,
          query,
          piiAllowed,
          codec.decode(query['cursor']),
        );
        return {
          body: {
            items: listed.items,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
          },
        };
      }
      case 'admin.customer.get':
        return {
          body: await customer.getCustomer360(
            tx,
            actor,
            id,
            context.capabilities.includes('customer.pii.read'),
          ),
        };
      case 'admin.customer.note':
        return { body: await customer.addCustomerNote(tx, actor, id, input('CustomerNoteWrite')) };
      case 'admin.sms.test.send': {
        const command = input('SmsTestSendWrite');
        const id = await queueControlledTestSms(tx, config, command.eventKey);
        await audit(tx, actor, 'sms.test.queued', 'SmsDelivery', id, ['eventKey'], command.reason);
        return { body: { id, status: 'queued' } };
      }
      case 'admin.sms.template.list':
        return { body: await smsManagement.listTemplates(tx) };
      case 'admin.sms.template.history':
        return { body: await smsManagement.history(tx, id) };
      case 'admin.sms.delivery.list':
        return { body: await smsManagement.deliveries(tx) };
      case 'admin.sms.provider.list':
        return { body: await smsProvider.listProviderTemplates(config.sms) };
      case 'admin.sms.template.update':
        return {
          body: await smsManagement.updateTemplate(
            tx,
            actor,
            id,
            expected,
            input('SmsTemplateWrite'),
          ),
        };
      case 'admin.sms.template.publish': {
        const draft = (await smsManagement.listTemplates(tx)).items.find(
          (item) => item.eventKey === id,
        );
        if (!draft) throw new DomainError('ResourceNotFound');
        requireVersion(draft.version, expected);
        let approved = true;
        if (draft.channel === 'otp') {
          const templates = await smsProvider.listProviderTemplates(config.sms);
          approved =
            !!draft.draftProviderTemplate &&
            smsProvider.approvedMatches(
              templates.items,
              draft.draftProviderTemplate,
              draft.draftBody,
            );
        }
        return {
          body: await smsManagement.publishTemplate(
            tx,
            actor,
            id,
            expected,
            input('SmsTemplateCommand'),
            approved,
          ),
        };
      }
      case 'admin.sms.template.toggle':
        return {
          body: await smsManagement.toggleTemplate(
            tx,
            actor,
            id,
            expected,
            input('SmsTemplateToggle'),
          ),
        };
      case 'admin.sms.template.submit': {
        const draft = (await smsManagement.listTemplates(tx)).items.find(
          (item) => item.eventKey === id,
        );
        if (draft) requireVersion(draft.version, expected);
        if (!draft || draft.channel !== 'otp' || !draft.draftProviderTemplate)
          throw new DomainError('ValidationError');
        smsManagement.validateSmsBody(draft.eventKey, draft.draftBody, draft.draftProviderTemplate);
        await smsProvider.submitProviderOtpTemplate(
          config.sms,
          draft.draftProviderTemplate,
          draft.draftBody,
        );
        return {
          body: await smsManagement.submitRecord(
            tx,
            actor,
            id,
            expected,
            input('SmsTemplateCommand').reason,
          ),
        };
      }
      case 'admin.sms.template.sync': {
        const draft = (await smsManagement.listTemplates(tx)).items.find(
          (item) => item.eventKey === id,
        );
        if (draft) requireVersion(draft.version, expected);
        if (!draft || draft.channel !== 'otp' || !draft.draftProviderTemplate)
          throw new DomainError('ValidationError');
        const templates = await smsProvider.listProviderTemplates(config.sms);
        const reported = templates.items.find((item) => item.name === draft.draftProviderTemplate);
        if (!reported) throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
        const matching =
          reported.smsMessage.trim() === draft.draftBody.replaceAll('{otp}', '%token').trim();
        return {
          body: await smsManagement.syncApproval(
            tx,
            actor,
            id,
            expected,
            matching ? reported.approvalStatus : 'Rejected',
            input('SmsTemplateCommand').reason,
          ),
        };
      }
      case 'admin.notification.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const includeRead = query['includeRead'] === 'true';
        const capabilityScope = [...context.capabilities].sort().join(',');
        const codec = cursorCodec(
          security.key,
          context.principalId +
            ':admin.notification.list:' +
            String(includeRead) +
            ':' +
            limit +
            ':' +
            capabilityScope,
        );
        const listed = await notification.listNotifications(
          tx,
          context.principalId,
          context.capabilities,
          query,
          codec.decode(query['cursor']),
        );
        return {
          body: {
            items: listed.items,
            unreadCount: listed.unreadCount,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
          },
        };
      }
      case 'admin.notification.state':
        return {
          body: await notification.updateNotificationState(
            tx,
            context.principalId,
            context.capabilities,
            id,
            input('AdminNotificationStateWrite'),
          ),
        };
      case 'admin.shipping.provider-service.list':
        return { body: await shipping.listProviderServices(tx) };
      case 'admin.shipping.provider-service.status': {
        const parts = id.split(':');
        if (parts.length !== 2 || !parts[0] || !parts[1]) throw new DomainError('ValidationError');
        return {
          body: await shipping.updateProviderServiceStatus(
            tx,
            actor,
            parts[0],
            parts[1],
            input('ShippingProviderServiceStatusWrite').status,
          ),
        };
      }
      case 'admin.shipping.rule.list':
        return { body: await shipping.listRules(tx, security.mediaOrigin) };
      case 'admin.shipping.rule.upsert':
        return {
          body: await shipping.upsertRule(
            tx,
            actor,
            input('ShippingRuleWrite'),
            security.mediaOrigin,
          ),
        };
      case 'admin.shipment.get':
        return { body: await shipping.getShipment(tx, id) };
      case 'admin.shipment.update':
        return {
          body: await shipping.updateShipment(tx, actor, id, expected, input('ShipmentPatch')),
        };
      case 'admin.order.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
        const status = typeof query['status'] === 'string' ? query['status'] : '';
        const codec = cursorCodec(
          security.key,
          context.principalId +
            ':admin.order.list:' +
            q +
            ':' +
            status +
            ':' +
            limit +
            ':' +
            canonicalJson({
              shipmentQuery: query['shipmentQuery'] ?? null,
              shipmentStatus: query['shipmentStatus'] ?? null,
            }),
        );
        const listed = await order.listOrders(tx, query, codec.decode(query['cursor']));
        return {
          body: {
            items: listed.items,
            pageInfo: {
              nextCursor: listed.nextPosition ? codec.encode(listed.nextPosition) : null,
              hasNextPage: listed.hasNextPage,
            },
          },
        };
      }
      case 'admin.order.get':
        return { body: await order.getOrder(tx, id) };
      case 'admin.order.transition':
        return {
          body: await order.transitionOrder(tx, actor, id, expected, input('OrderTransition')),
        };
      case 'admin.order.cancel':
        return {
          body: await order.cancelOrder(
            tx,
            actor,
            id,
            expected,
            input('OrderCancelWrite'),
            context.capabilities.includes('payment.reconcile'),
          ),
        };
      case 'admin.order.note':
        return { body: await order.addOrderNote(tx, actor, id, input('OrderNoteWrite')) };
      case 'admin.operations.reconciliation':
        return { body: await reconciliation.reconciliationReport(tx) };
      case 'admin.operations.reconciliation.expireReservation':
        return { body: await reconciliation.expireReservationRepair(tx, actor, id) };
      case 'admin.dataExchange.productExport':
        return { body: await dataExchange.exportProducts(tx) };
      case 'admin.dataExchange.productImportPreview':
        return {
          body: await dataExchange.previewProductImport(tx, input('ProductImportRequest').csv),
        };
      case 'admin.dataExchange.productImport': {
        const value = input('ProductImportExecute');
        return {
          body: await dataExchange.importProducts(tx, actor, value.csv, value.reason),
        };
      }
      case 'admin.reporting.analytics':
        return { body: await reporting.analytics(tx) };
      case 'admin.reporting.checkoutFunnel':
        return { body: await checkoutFunnelReporting.checkoutFunnel(tx, query) };
      case 'admin.reporting.rum':
        return { body: await analyticsRum.rumReport(tx, query) };
      case 'admin.errors.report':
        return { body: await errorMonitoring.errorReport(tx, query) };
      case 'admin.errors.events':
        return {
          body: await errorMonitoring.recordBrowserErrors(
            tx,
            'admin',
            input('ErrorMonitorBatch').events,
          ),
        };
      case 'admin.reporting.marketing':
        return { body: await reporting.marketing(tx) };
      case 'admin.staff.list':
        return { body: await adminAccess.staffList(tx, query, cursor()) };
      case 'admin.staff.get':
        return { body: await adminAccess.staffView(tx, id) };
      case 'admin.staff.update':
        return {
          body: await adminAccess.updateStaff(tx, actor, id, expected, input('StaffAccessPatch')),
        };
      case 'admin.staff.roles':
        return {
          body: await adminAccess.assignStaffRoles(
            tx,
            actor,
            id,
            expected,
            input('StaffRoleAssignment'),
          ),
        };
      case 'admin.staff.disable':
        return {
          body: await adminAccess.disableStaffUser(tx, actor, id, expected, input('Reason').reason),
        };
      case 'admin.role.list':
        return { body: await adminAccess.roleList(tx, query, cursor()) };
      case 'admin.role.get':
        return { body: await adminAccess.roleView(tx, id) };
      case 'admin.role.create':
        return { body: await adminAccess.createRole(tx, actor, input('AdminRoleCreate')) };
      case 'admin.role.update':
        return {
          body: await adminAccess.updateRole(tx, actor, id, expected, input('AdminRoleWrite')),
        };
      case 'admin.role.retire':
        return {
          body: await adminAccess.retireRole(tx, actor, id, expected, input('Reason').reason),
        };
      case 'admin.permission.list':
        return { body: await adminAccess.permissionList(tx) };
      case 'admin.job.list':
        return { body: await operations.jobList(tx, query, cursor()) };
      case 'admin.job.action':
        return { body: await operations.jobAction(tx, actor, id, expected, input('JobAction')) };
      case 'admin.audit.search':
        return { body: await operations.auditSearch(tx, actor, query, cursor()) };
      case 'admin.audit.get':
        return { body: await operations.auditRead(tx, actor, id, query['purpose']) };
      case 'admin.brand.create': {
        const value = input('BrandCreate');
        if (value.mediaAssetId) await requireReady(tx, value.mediaAssetId);
        return { body: await taxonomy.createBrand(tx, actor, value) };
      }
      case 'admin.brand.get':
        return { body: await taxonomy.getBrand(tx, id) };
      case 'admin.brand.update': {
        const value = input('BrandPatch');
        if (value.mediaAssetId) await requireReady(tx, value.mediaAssetId);
        const result = await taxonomy.updateBrand(tx, actor, id, expected, value);
        await refreshAffected(tx, 'brand', id);
        return { body: result };
      }
      case 'admin.brand.archive': {
        const result = await taxonomy.archiveBrand(
          tx,
          actor,
          id,
          expected,
          input('MerchandisingCommand').reason,
        );
        await refreshAffected(tx, 'brand', id);
        return { body: result };
      }
      case 'admin.brand.restore': {
        const result = await taxonomy.restoreBrand(
          tx,
          actor,
          id,
          expected,
          input('MerchandisingCommand').reason,
        );
        await refreshAffected(tx, 'brand', id);
        return { body: result };
      }
      case 'admin.brand.delete':
        return {
          body: await taxonomy.deleteBrand(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.promotion.list':
        return { body: await promotion.listPromotions(tx, query, cursor()) };
      case 'admin.promotion.create':
        return { body: await promotion.createPromotion(tx, actor, input('PromotionWrite')) };
      case 'admin.promotion.get':
        return { body: await promotion.getPromotion(tx, id) };
      case 'admin.promotion.update':
        return {
          body: await promotion.updatePromotion(tx, actor, id, expected, input('PromotionWrite')),
        };
      case 'admin.promotion.activate':
        return {
          body: await promotion.activatePromotion(
            tx,
            actor,
            id,
            expected,
            input('PromotionCommand').reason,
          ),
        };
      case 'admin.promotion.retire':
        return {
          body: await promotion.retirePromotion(
            tx,
            actor,
            id,
            expected,
            input('PromotionCommand').reason,
          ),
        };
      case 'admin.collection.create':
        return {
          body: await merchandising.createCollection(tx, actor, input('ProductCollectionCreate')),
        };
      case 'admin.collection.get':
        return { body: await merchandising.getCollection(tx, id) };
      case 'admin.collection.update':
        return {
          body: await merchandising.updateCollection(
            tx,
            actor,
            id,
            expected,
            input('ProductCollectionPatch'),
          ),
        };
      case 'admin.collection.selection':
        return {
          body: await merchandising.replaceCollectionSelection(
            tx,
            actor,
            id,
            expected,
            input('ProductCollectionSelection'),
          ),
        };
      case 'admin.collection.activate':
        return {
          body: await merchandising.activateCollection(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.collection.archive':
        return {
          body: await merchandising.archiveCollection(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.collection.delete':
        return {
          body: await merchandising.deleteCollection(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.banner.create': {
        const value = input('MerchandisingBannerCreate');
        if (value.mediaAssetId) await requireReady(tx, value.mediaAssetId);
        return { body: await merchandising.createBanner(tx, actor, value) };
      }
      case 'admin.banner.get':
        return { body: await merchandising.getBanner(tx, id) };
      case 'admin.banner.update': {
        const value = input('MerchandisingBannerPatch');
        if (value.mediaAssetId) await requireReady(tx, value.mediaAssetId);
        return { body: await merchandising.updateBanner(tx, actor, id, expected, value) };
      }
      case 'admin.banner.activate': {
        const banner = await merchandising.getBanner(tx, id);
        if (banner.targetMode === 'dynamic') {
          if (!banner.dynamicTargetType || !banner.dynamicTargetId)
            throw new DomainError('ValidationError');
          if (banner.dynamicTargetType === 'product_collection') {
            const collection = await merchandising.getCollection(tx, banner.dynamicTargetId);
            if (collection.status !== 'active' || !collection.displayName)
              throw new DomainError('Conflict', { reasonCode: 'DynamicTargetNotPublic' });
          } else {
            const ownerType =
              banner.dynamicTargetType === 'brand'
                ? 'brand'
                : banner.dynamicTargetType === 'product'
                  ? 'product'
                  : 'category';
            if (ownerType === 'brand') {
              if ((await taxonomy.getBrand(tx, banner.dynamicTargetId)).status !== 'active')
                throw new DomainError('Conflict', { reasonCode: 'DynamicTargetNotPublic' });
            } else if (ownerType === 'product') {
              if (!(await catalog.getProduct(tx, banner.dynamicTargetId)).active)
                throw new DomainError('Conflict', { reasonCode: 'DynamicTargetNotPublic' });
            } else {
              const category = await taxonomy.getCategory(tx, banner.dynamicTargetId);
              if (
                category.status !== 'active' ||
                (banner.dynamicTargetType === 'category' && category.parentId !== null) ||
                (banner.dynamicTargetType === 'subcategory' && category.parentId === null)
              )
                throw new DomainError('Conflict', { reasonCode: 'DynamicTargetNotPublic' });
            }
            if (!(await seo.ownerRoute(tx, ownerType, banner.dynamicTargetId)))
              throw new DomainError('Conflict', { reasonCode: 'DynamicTargetRouteRequired' });
          }
        }
        return {
          body: await merchandising.activateBanner(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      }
      case 'admin.banner.archive':
        return {
          body: await merchandising.archiveBanner(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.banner.delete':
        return {
          body: await merchandising.deleteBanner(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.bannerList.create':
        return {
          body: await merchandising.createBannerList(
            tx,
            actor,
            input('MerchandisingBannerListCreate'),
          ),
        };
      case 'admin.bannerList.get':
        return { body: await merchandising.getBannerList(tx, id) };
      case 'admin.bannerList.update':
        return {
          body: await merchandising.updateBannerList(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingBannerListPatch'),
          ),
        };
      case 'admin.bannerList.activate':
        return {
          body: await merchandising.activateBannerList(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.bannerList.archive':
        return {
          body: await merchandising.archiveBannerList(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.bannerList.delete':
        return {
          body: await merchandising.deleteBannerList(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.landing.create': {
        const value = input('MerchandisingLandingCreate');
        for (const item of value.items) await requireReady(tx, item.mediaAssetId);
        return { body: await merchandising.createLanding(tx, actor, value) };
      }
      case 'admin.landing.get':
        return { body: await merchandising.getLanding(tx, id) };
      case 'admin.landing.update': {
        const value = input('MerchandisingLandingPatch');
        for (const item of value.items ?? []) await requireReady(tx, item.mediaAssetId);
        return { body: await merchandising.updateLanding(tx, actor, id, expected, value) };
      }
      case 'admin.landing.activate':
        return {
          body: await merchandising.activateLanding(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.landing.archive':
        return {
          body: await merchandising.archiveLanding(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.homeTemplate.get':
        return { body: await merchandising.getHomeTemplate(tx) };
      case 'admin.homeTemplate.preview': {
        const preview = await merchandising.previewHomeTemplate(
          tx,
          typeof query['revisionNumber'] === 'string' ? query['revisionNumber'] : undefined,
        );
        try {
          return {
            body: {
              ...preview,
              presentation: await storefront.homePage(tx, security, preview.sections),
            },
          };
        } catch (error) {
          if (!(error instanceof DomainError)) throw error;
          return { body: { ...preview, presentationError: error.code } };
        }
      }
      case 'admin.homeTemplate.history':
        return { body: await merchandising.homeTemplateHistory(tx) };
      case 'admin.homeTemplate.updateDraft':
        return {
          body: await merchandising.updateHomeTemplateDraft(
            tx,
            actor,
            expected,
            input('HomeTemplateDraftWrite'),
          ),
        };
      case 'admin.homeTemplate.rollback':
        return {
          body: await merchandising.rollbackHomeTemplateDraft(
            tx,
            actor,
            expected,
            input('HomeTemplateRollback'),
          ),
        };
      case 'admin.homeTemplate.schedule':
        return {
          body: await merchandising.scheduleHomeTemplatePublication(
            tx,
            actor,
            expected,
            input('HomeTemplateScheduleWrite'),
          ),
        };
      case 'admin.homeTemplate.schedule.cancel':
        return {
          body: await merchandising.cancelHomeTemplatePublication(
            tx,
            actor,
            expected,
            input('HomeTemplateScheduleCancel'),
          ),
        };
      case 'admin.homeTemplate.publish':
        return {
          body: await merchandising.publishHomeTemplate(
            tx,
            actor,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.collection.list':
      case 'admin.banner.list':
      case 'admin.bannerList.list':
      case 'admin.landing.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const search = typeof query['q'] === 'string' ? query['q'] : '';
        const codec = cursorCodec(
          security.key,
          context.principalId + ':' + op + ':' + search + ':' + limit,
        );
        const position = codec.decode(query['cursor']);
        const rows =
          op === 'admin.collection.list'
            ? await merchandising.collectionIds(tx, search, limit, position)
            : op === 'admin.banner.list'
              ? await merchandising.bannerIds(tx, search, limit, position)
              : op === 'admin.bannerList.list'
                ? await merchandising.bannerListIds(tx, search, limit, position)
                : await merchandising.landingIds(tx, search, limit, position);
        const hasNextPage = rows.length > limit;
        const ids = rows.slice(0, limit);
        const last = ids.at(-1);
        const pageInfo = {
          nextCursor: hasNextPage && last ? codec.encode(last) : null,
          hasNextPage,
        };
        if (op === 'admin.collection.list') {
          return {
            body: {
              items: await Promise.all(ids.map((row) => merchandising.getCollection(tx, row.id))),
              pageInfo,
            },
          };
        }
        if (op === 'admin.bannerList.list') {
          return {
            body: {
              items: await Promise.all(ids.map((row) => merchandising.getBannerList(tx, row.id))),
              pageInfo,
            },
          };
        }
        if (op === 'admin.banner.list') {
          const items = await Promise.all(ids.map((row) => merchandising.getBanner(tx, row.id)));
          const assetIds = items.flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : []));
          const media = await mediaViews(tx, assetIds, security.mediaOrigin);
          return {
            body: {
              items: items.map((item) =>
                merchandising.bannerListItem(
                  item,
                  item.mediaAssetId ? (media.get(item.mediaAssetId) ?? null) : null,
                ),
              ),
              pageInfo,
            },
          };
        }
        return {
          body: {
            items: await merchandising.landingListItems(
              tx,
              ids.map((row) => row.id),
            ),
            pageInfo,
          },
        };
      }
      case 'admin.category.createRoot':
      case 'admin.subcategory.create': {
        const isSubcategory = op === 'admin.subcategory.create';
        const value = isSubcategory ? input('SubcategoryCreate') : input('RootCategoryCreate');
        const slug = value.slug.trim();
        if (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug))
          throw new DomainError('ValidationError', { reasonCode: 'InvalidSlug' });
        let parentId: string | undefined;
        if (isSubcategory) {
          const child = input('SubcategoryCreate');
          const parent = await taxonomy.getCategory(tx, child.parentId);
          if (parent.parentId !== null || parent.status !== 'active')
            throw new DomainError('ValidationError', { reasonCode: 'RootCategoryRequired' });
          parentId = child.parentId;
        }
        const created = await taxonomy.createCategory(tx, actor, {
          name: value.name,
          ...(value.mediaAssetId ? { mediaAssetId: value.mediaAssetId } : {}),
          ...(value.description ? { description: value.description } : {}),
          expectedStructureVersion: value.expectedStructureVersion,
          ...(value.saleChannelPolicy ? { saleChannelPolicy: value.saleChannelPolicy } : {}),
          ...(parentId ? { parentId } : {}),
        });
        const namespace = (await seo.namespaces(tx)).items[0];
        if (!namespace) throw new DomainError('ServiceUnavailable');
        await seo.reserveRoute(tx, actor, {
          ownerType: 'category',
          ownerId: created.id,
          ownerVersion: created.version,
          namespaceId: namespace.id,
          path: '/product-category/' + slug + '/',
          reason: isSubcategory ? 'Create subcategory route' : 'Create category route',
        });
        return {
          body: await taxonomy.activateCategory(
            tx,
            actor,
            created.id,
            created.version,
            isSubcategory ? 'Subcategory created with route' : 'Category created with route',
          ),
        };
      }
      case 'admin.product.onboard': {
        const i = input('ProductOnboardingCreate');
        if (i.weightG !== undefined || i.weightEvidenceSource !== undefined) {
          if (!i.weightG || !i.weightEvidenceSource)
            throw new DomainError('ValidationError', {
              reasonCode: 'ShippingWeightEvidenceRequired',
            });
          shippingWeight.checkedShippingWeight(i.weightG, i.weightEvidenceSource);
        }
        if (i.subcategoryId) {
          const subcategory = await taxonomy.getCategory(tx, i.subcategoryId);
          if (subcategory.parentId === null || subcategory.status !== 'active')
            throw new DomainError('ValidationError', { reasonCode: 'ActiveSubcategoryRequired' });
        }
        const product = await catalog.createProduct(tx, actor, {
          title: i.title,
          active: i.active ?? true,
          saleChannelMode: i.saleChannelMode,
          ...(i.description ? { shortDescription: i.description } : {}),
          ...(i.quickView ? { quickView: i.quickView } : {}),
          ...(i.brandId ? { brandId: i.brandId } : {}),
          ...(i.subcategoryId
            ? { categoryIds: [i.subcategoryId], primaryCategoryId: i.subcategoryId }
            : {}),
        });
        const namespace = (await seo.namespaces(tx)).items[0];
        if (!namespace) throw new DomainError('ServiceUnavailable');
        const productPath = await seo.productPathFromTitle(
          tx,
          namespace.id,
          product.title,
          product.id,
        );
        await seo.reserveRoute(tx, actor, {
          ownerType: 'product',
          ownerId: product.id,
          ownerVersion: product.version,
          namespaceId: namespace.id,
          path: productPath,
          reason: 'Create product route from title',
        });
        const sku = await catalog.createSku(tx, actor, product.id, product.version, {
          code: 'DM-' + product.id.replaceAll('-', '').slice(0, 16).toUpperCase(),
          options: [],
        });
        const verifiedSku =
          i.weightG !== undefined && i.weightEvidenceSource !== undefined
            ? await shippingWeight.updateSkuShippingWeight(tx, actor, sku.id, sku.version, {
                weightG: i.weightG,
                evidenceSource: i.weightEvidenceSource,
                reason: 'Verified shipping weight during product creation',
              })
            : sku;
        const policy = await pricing.pricingPolicy(tx);
        const effectiveAt = await pricing.pricingNow(tx);
        const price = await pricing.setPrice(tx, actor, sku.id, null, undefined, {
          moneyUnitId: policy.moneyUnitId,
          financePolicyVersion: policy.financePolicyVersion,
          periods: [
            {
              validFrom: effectiveAt,
              selling: { amount: i.priceToman, unit: 'toman' },
            },
          ],
          reason: 'Initial product price',
        });
        const primaryLocation = (await inventory.locations(tx)).items.find(
          (location) => location.code === 'primary',
        );
        if (!primaryLocation)
          throw new DomainError('Conflict', { reasonCode: 'PrimaryStockLocationMissing' });
        const initialInventory = await inventory.createAccount(tx, actor, {
          skuId: sku.id,
          stockLocationId: primaryLocation.id,
          initialOnHand: i.initialStock,
          reason: 'Initial product stock',
        });
        await changed(product.id, ['product', 'route', 'sku', 'price', 'inventory']);
        return {
          body: {
            product: await catalog.getProduct(tx, product.id),
            sku: verifiedSku,
            price,
            inventory: initialInventory,
          },
        };
      }
      case 'admin.category.create':
        return { body: await taxonomy.createCategory(tx, actor, input('CategoryCreate')) };
      case 'admin.category.get':
        return { body: await taxonomy.getCategory(tx, id) };
      case 'admin.category.update': {
        const patch = input('CategoryPatch');
        const result = await taxonomy.updateCategory(tx, actor, id, expected, patch);
        if (taxonomy.categoryPatchRequiresProductRefresh(patch))
          await refreshAffected(tx, 'category', id);
        return { body: result };
      }
      case 'admin.category.archive': {
        const result = await taxonomy.archiveCategory(
          tx,
          actor,
          id,
          expected,
          input('MerchandisingCommand').reason,
        );
        await refreshAffected(tx, 'category', id);
        return { body: result };
      }
      case 'admin.category.delete':
        return {
          body: await taxonomy.deleteCategory(
            tx,
            actor,
            id,
            expected,
            input('MerchandisingCommand').reason,
          ),
        };
      case 'admin.category.move': {
        const result = await taxonomy.moveCategory(tx, actor, id, expected, input('CategoryMove'));
        await refreshAffected(tx, 'category', id);
        return { body: result };
      }
      case 'admin.category.activate': {
        if (!(await seo.ownerRoute(tx, 'category', id)))
          throw new DomainError('Conflict', { reasonCode: 'RouteRequired' });
        const result = await taxonomy.activateCategory(
          tx,
          actor,
          id,
          expected,
          input('Reason').reason,
        );
        await refreshAffected(tx, 'category', id);
        return { body: result };
      }
      case 'admin.product.bulk': {
        const value = input('ProductBulkRequest');
        if (!context.capabilities.includes('catalog.product.update'))
          throw new DomainError('PermissionDenied');
        if (new Set(value.items.map((item) => item.id)).size !== value.items.length)
          throw new DomainError('ValidationError', { reasonCode: 'DuplicateProduct' });
        if (value.action === 'set_brand' && !Object.prototype.hasOwnProperty.call(value, 'brandId'))
          throw new DomainError('ValidationError', { reasonCode: 'BrandRequired' });
        if (value.action === 'set_categories' && value.categoryIds === undefined)
          throw new DomainError('ValidationError', { reasonCode: 'CategoriesRequired' });
        if (value.action === 'set_sale_channel' && value.saleChannelMode === undefined)
          throw new DomainError('ValidationError', { reasonCode: 'SaleChannelRequired' });
        if (
          (value.action === 'activate' || value.action === 'deactivate') &&
          (value.brandId !== undefined ||
            value.categoryIds !== undefined ||
            value.saleChannelMode !== undefined)
        )
          throw new DomainError('ValidationError');
        if (
          value.action === 'set_brand' &&
          (value.categoryIds !== undefined || value.saleChannelMode !== undefined)
        )
          throw new DomainError('ValidationError');
        if (
          value.action === 'set_categories' &&
          (value.brandId !== undefined || value.saleChannelMode !== undefined)
        )
          throw new DomainError('ValidationError');
        if (
          value.action === 'set_sale_channel' &&
          (value.brandId !== undefined || value.categoryIds !== undefined)
        )
          throw new DomainError('ValidationError');

        const items: Schemas['ProductAdmin'][] = [];
        for (const item of value.items) {
          if (value.action === 'activate' || value.action === 'deactivate') {
            const result = await catalog.updateProduct(tx, actor, item.id, item.version, {
              active: value.action === 'activate',
            });
            await changed(item.id, ['active']);
            items.push(result);
            continue;
          }
          if (value.action === 'set_brand') {
            const result = await catalog.updateProduct(tx, actor, item.id, item.version, {
              brandId: value.brandId ?? null,
            });
            await changed(item.id, ['brandId']);
            items.push(result);
            continue;
          }
          if (value.action === 'set_sale_channel') {
            const result = await catalog.updateProduct(tx, actor, item.id, item.version, {
              saleChannelMode: value.saleChannelMode!,
            });
            await changed(item.id, ['saleChannelMode']);
            items.push(result);
            continue;
          }
          const categoryIds = value.categoryIds ?? [];
          const result = await catalog.updateProduct(tx, actor, item.id, item.version, {
            categoryIds,
            primaryCategoryId: categoryIds[0] ?? null,
          });
          await changed(item.id, ['categoryIds', 'primaryCategoryId']);
          items.push(result);
        }
        return { body: { action: value.action, count: items.length, items } };
      }
      case 'admin.catalog-presentation.list':
        return { body: await catalogPresentation.listDefinitions(tx, query) };
      case 'admin.catalog-presentation.create':
        return {
          body: await catalogPresentation.createDefinition(
            tx,
            actor,
            input('ProductPresentationDefinitionCreate'),
          ),
        };
      case 'admin.catalog-presentation.update':
        return {
          body: await catalogPresentation.updateDefinition(
            tx,
            actor,
            id,
            expected,
            input('ProductPresentationDefinitionPatch'),
          ),
        };
      case 'admin.product.create':
        return { body: await catalog.createProduct(tx, actor, input('ProductCreate')) };
      case 'admin.product.get':
        return { body: await catalog.getProduct(tx, id) };
      case 'admin.product.update': {
        const patch = input('ProductPatch');
        const result = await catalog.updateProduct(tx, actor, id, expected, patch);
        await changed(id, Object.keys(patch));
        return { body: result };
      }
      case 'admin.product.eligibility': {
        const result = await catalog.eligibility(
          tx,
          actor,
          id,
          expected,
          input('SaleEligibilityChange'),
        );
        await changed(id, ['sale_eligibility'], false);
        return { body: result };
      }
      case 'admin.product.archive': {
        const result = await catalog.transitionProduct(
          tx,
          actor,
          id,
          expected,
          'archived',
          input('Reason').reason,
        );
        await refreshProduct(tx, id);
        await appendEvent(tx, actor, 'catalog.product.archived.v1', 'Product', id, result.version, {
          productId: id,
          productVersion: result.version,
          reasonCode: 'staff_request',
        });
        return { body: result };
      }
      case 'admin.sku.get':
        return { body: await catalog.getSku(tx, id) };
      case 'admin.sku.list':
        return { body: await catalog.skuList(tx, id) };
      case 'admin.sku.create': {
        const result = await catalog.createSku(tx, actor, id, expected, input('SkuCreate'));
        await changed(id, ['sku']);
        return { body: result, ownerVersion: (await catalog.getProduct(tx, id)).version };
      }
      case 'admin.sku.weight.update': {
        const result = await shippingWeight.updateSkuShippingWeight(
          tx,
          actor,
          id,
          expected,
          input('SkuShippingWeightUpdate'),
        );
        return {
          body: result,
          ownerVersion: (await catalog.getProduct(tx, result.productId)).version,
        };
      }
      case 'admin.sku.weight.bulk':
        return {
          body: await shippingWeight.bulkSkuShippingWeights(
            tx,
            actor,
            input('SkuShippingWeightBatch'),
          ),
        };
      case 'admin.sku.weight.missing':
        return {
          body: await shippingWeight.missingShippingWeights(
            tx,
            typeof query['cursor'] === 'string' ? query['cursor'] : undefined,
          ),
        };
      case 'admin.sku.weight.history':
        return { body: await shippingWeight.listSkuShippingWeightHistory(tx, id) };
      case 'admin.sku.enable':
      case 'admin.sku.disable':
      case 'admin.sku.archive': {
        const target = op.endsWith('enable')
          ? 'enabled'
          : op.endsWith('disable')
            ? 'disabled'
            : 'archived';
        const result = await catalog.skuTransition(
          tx,
          actor,
          id,
          expected,
          target,
          input('Reason').reason,
        );
        await changed(result.productId, ['sku']);
        return {
          body: result,
          ownerVersion: (await catalog.getProduct(tx, result.productId)).version,
        };
      }
      case 'admin.media.authorize':
        return { body: await authorizeUpload(tx, actor, input('UploadAuthorize')) };
      case 'admin.media.get':
        return { body: await getMedia(tx, id, security.mediaOrigin) };
      case 'admin.media.retire': {
        await lockAsset(tx, id);
        await productMedia.assertNoMediaReferences(tx, id);
        return { body: await retireMedia(tx, actor, id, expected, input('Reason').reason) };
      }
      case 'admin.media.reprocess':
        return { body: await requestReprocess(tx, actor, id, expected) };
      case 'admin.media.retry': {
        const asset = await getMedia(tx, id, security.mediaOrigin);
        requireVersion(asset.version, expected);
        if (asset.state !== 'failed') throw new DomainError('InvalidStateTransition');
        await operations.retryMediaDelivery(tx, id);
        await audit(
          tx,
          actor,
          'media.retry',
          'MediaAsset',
          id,
          ['delivery_retry'],
          input('Reason').reason,
        );
        return {
          body: {
            operationId: actor.operationId,
            resourceId: id,
            state: 'pending',
            statusUrl: '/api/v1/admin/media/' + id,
          },
        };
      }
      case 'admin.product.media.list':
        return { body: await productMedia.usages(tx, id, security.mediaOrigin) };
      case 'admin.product.media.attach': {
        const result = await productMedia.attach(
          tx,
          actor,
          id,
          expected,
          input('MediaAttach'),
          security.mediaOrigin,
        );
        await changed(id, ['media']);
        return result;
      }
      case 'admin.product.media.update':
      case 'admin.product.media.primary':
      case 'admin.product.media.detach': {
        const action = op.endsWith('update')
          ? 'alt'
          : op.endsWith('primary')
            ? 'primary'
            : 'detach';
        const patch = action === 'alt' ? input('MediaUsagePatch') : null;
        const result = await productMedia.changeUsage(
          tx,
          actor,
          id,
          usageId,
          expected,
          action,
          patch?.alt ?? '',
          security.mediaOrigin,
          patch?.presentationPreset,
        );
        await changed(id, ['media']);
        return result;
      }
      case 'admin.product.media.reorder': {
        const result = await productMedia.reorder(
          tx,
          actor,
          id,
          expected,
          input('MediaReorder').orderedUsageIds,
        );
        await changed(id, ['media_order']);
        return { body: result };
      }
      case 'admin.pricing.control':
        return { body: await pricing.pricingControl(tx, query, cursor()) };
      case 'admin.pricing.policy':
        return { body: await pricing.pricingPolicy(tx) };
      case 'admin.price.current':
        return { body: await pricing.currentPrice(tx, id) };
      case 'admin.price.history':
        return { body: await pricing.priceHistory(tx, id, query, cursor()) };
      case 'admin.price.create':
        await catalog.assertSku(tx, id);
        return {
          body: await pricing.setPrice(tx, actor, id, null, undefined, input('PriceTimelineWrite')),
        };
      case 'admin.price.change':
        await catalog.assertSku(tx, await pricing.timelineSku(tx, id));
        return {
          body: await pricing.setPrice(tx, actor, '', id, expected, input('PriceTimelineWrite')),
        };
      case 'admin.price.schedule': {
        const value = input('PriceScheduleWrite');
        await catalog.assertSku(tx, value.skuId);
        return {
          body: await pricing.schedulePrice(tx, actor, id, expected, value),
        };
      }
      case 'admin.inventory.ledger':
        return { body: await inventory.ledger(tx, query, cursor()) };
      case 'admin.inventory.locations':
        return { body: await inventory.locations(tx) };
      case 'admin.inventory.read':
        return { body: await inventory.inventoryForSku(tx, id) };
      case 'admin.inventory.create':
        await catalog.assertSku(tx, input('InventoryAccountCreate').skuId);
        return { body: await inventory.createAccount(tx, actor, input('InventoryAccountCreate')) };
      case 'admin.inventory.adjust':
        return {
          body: await inventory.adjustStock(tx, actor, id, expected, input('InventoryAdjust')),
        };
      case 'admin.inventory.movements':
        return { body: await inventory.movements(tx, id, query, cursor()) };
      case 'admin.seo.control':
        return { body: await seo.controlCenter(tx, query, cursor()) };
      case 'admin.seo.health':
        return { body: await seoHealth.seoHealthPage(tx, query, cursor()) };
      case 'admin.seo.namespaces':
        return { body: await seo.namespaces(tx) };
      case 'admin.seo.owner': {
        const kind = query['ownerType'];
        if (kind !== 'product' && kind !== 'category' && kind !== 'brand')
          throw new DomainError('ValidationError');
        if (!context.capabilities.includes('catalog.' + kind + '.read'))
          throw new DomainError('PermissionDenied');
        const route = await seo.ownerRoute(tx, kind, String(query['ownerId']));
        if (!route) throw new DomainError('ResourceNotFound');
        return { body: await seo.routeAdmin(tx, route.id) };
      }
      case 'admin.seo.reserve': {
        const i = input('RouteReserve');
        if (!context.capabilities.includes('catalog.' + i.ownerType + '.read'))
          throw new DomainError('PermissionDenied');
        const owner =
          i.ownerType === 'product'
            ? await catalog.getProduct(tx, i.ownerId)
            : i.ownerType === 'brand'
              ? await taxonomy.getBrand(tx, i.ownerId)
              : await taxonomy.getCategory(tx, i.ownerId);
        requireVersion(owner.version, i.ownerVersion);
        return { body: await seo.reserveRoute(tx, actor, i) };
      }
      case 'admin.seo.get':
        return { body: await seo.routeAdmin(tx, id) };
      case 'admin.seo.metadata.get':
      case 'admin.seo.metadata.update':
      case 'admin.seo.slug': {
        const route = await seo.routeRecord(tx, id);
        if (!context.capabilities.includes('catalog.' + route.kind + '.read'))
          throw new DomainError('PermissionDenied');
        const facts = await storefront.ownerFacts(tx, route);
        if (op === 'admin.seo.slug') {
          requireVersion(facts.version, input('SlugChange').ownerVersion);
          const result = await seo.changeSlug(tx, actor, id, expected, input('SlugChange'));
          if (route.kind === 'product') await refreshProduct(tx, route.owner_id!);
          return { body: result };
        }
        if (op === 'admin.seo.metadata.update')
          await seo.updateMetadata(tx, actor, id, expected, input('MetadataWrite'));
        return {
          body: await seo.metadataAdmin(tx, route, facts.title, facts.description, facts.visible),
        };
      }
      case 'admin.catalog.quality':
        return { body: await catalogQuality.catalogQualityPage(tx, query, cursor()) };
      case 'admin.product.list':
      case 'admin.brand.list':
      case 'admin.category.list': {
        const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
        const kind = op.split('.')[1]!;
        const search = typeof query['q'] === 'string' ? query['q'] : '';
        const effectiveSaleChannel =
          kind === 'product' &&
          (query['effectiveSaleChannel'] === 'online_and_in_store' ||
            query['effectiveSaleChannel'] === 'in_store_only')
            ? query['effectiveSaleChannel']
            : undefined;
        const saleChannelSource =
          kind === 'product' &&
          (query['saleChannelSource'] === 'product' ||
            query['saleChannelSource'] === 'primary_category' ||
            query['saleChannelSource'] === 'ancestor_category' ||
            query['saleChannelSource'] === 'global')
            ? query['saleChannelSource']
            : undefined;
        const codec = cursorCodec(
            security.key,
            context.principalId +
              ':' +
              op +
              ':' +
              search +
              ':' +
              limit +
              ':' +
              (effectiveSaleChannel ?? '') +
              ':' +
              (saleChannelSource ?? ''),
          ),
          position = codec.decode(query['cursor']);
        const rows =
          kind === 'product'
            ? await adminProductIds(
                tx,
                search,
                limit,
                position,
                effectiveSaleChannel,
                saleChannelSource,
              )
            : await taxonomy.adminTaxonomyIds(
                tx,
                kind === 'brand' ? 'brand' : 'category',
                search,
                limit,
                position,
                kind === 'category' && (query['kind'] === 'root' || query['kind'] === 'subcategory')
                  ? query['kind']
                  : 'all',
              );
        const hasNextPage = rows.length > limit,
          ids = rows.slice(0, limit),
          last = ids.at(-1);
        return {
          body: {
            items: await Promise.all(
              ids.map((r) =>
                kind === 'product'
                  ? catalog.getProduct(tx, r.id)
                  : kind === 'brand'
                    ? taxonomy.getBrand(tx, r.id)
                    : taxonomy.getCategory(tx, r.id),
              ),
            ),
            pageInfo: { nextCursor: hasNextPage && last ? codec.encode(last) : null, hasNextPage },
          },
          ...(kind === 'category' ? { ownerVersion: await taxonomy.structureVersion(tx) } : {}),
        };
      }
      default:
        throw new DomainError('ResourceNotFound');
    }
  }
  async function refreshAffected(
    tx: TransactionContext,
    kind: 'brand' | 'category',
    id: string,
  ): Promise<void> {
    const ids = await affectedProducts(
      tx,
      kind === 'brand' ? id : null,
      kind === 'category' ? await taxonomy.descendants(tx, id) : [],
    );
    for (const productId of ids) {
      await catalog.lockProduct(tx, productId);
      await refreshProduct(tx, productId);
    }
  }
  for (const [path, methods] of Object.entries(spec.paths))
    for (const [method, operation] of Object.entries(methods)) {
      if (!path.startsWith('/api/v1/admin/') && !path.startsWith('/api/v1/storefront/')) continue;
      if (operation.operationId === 'admin.media.source') continue;
      const inputValidator = operation.requestBody
        ? ajv.compile(refs(operation.requestBody.content['application/json'].schema) as JsonSchema)
        : null;
      const status = Number(Object.keys(operation.responses).find((s) => s.startsWith('2')));
      const responseSchema =
        operation.responses[String(status)]?.content?.['application/json']?.schema;
      const outputValidator = responseSchema
        ? ajv.compile(refs(responseSchema) as JsonSchema)
        : null;
      const parameters = operation.parameters ?? [];
      const pathParams = parameters.filter((p) => p.in === 'path');
      const requiredPathParams = pathParams.filter((p) => p.required).map((p) => p.name);
      const pathValidator = ajv.compile({
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(pathParams.map((p) => [p.name, refs(p.schema)])),
        ...(requiredPathParams.length ? { required: requiredPathParams } : {}),
      });
      const queryParams = parameters.filter((p) => p.in === 'query');
      const queryValidator = ajv.compile({
        type: 'object',
        additionalProperties: false,
        properties: Object.fromEntries(queryParams.map((p) => [p.name, refs(p.schema)])),
      });
      instance.route<{ Params: Record<string, string>; Querystring: Record<string, unknown> }>({
        method: method.toUpperCase(),
        url: path.replace(/\{([^}]+)\}/g, ':$1'),
        handler: async (request, reply) => {
          const browserProof = proof(request);
          const unsafe = method !== 'get';
          const query = { ...request.query };
          for (const param of queryParams)
            if (
              param.schema['type'] === 'integer' &&
              typeof query[param.name] === 'string' &&
              /^\d+$/.test(query[param.name] as string)
            )
              query[param.name] = Number(query[param.name]);
          if (
            !pathValidator(request.params) ||
            !queryValidator(query) ||
            (inputValidator && !inputValidator(request.body))
          )
            throw new DomainError('ValidationError');
          const header = (name: string) =>
            typeof request.headers[name] === 'string' ? request.headers[name] : '';
          if (unsafe && !/^[\x21-\x7e]{16,128}$/.test(header('idempotency-key')))
            throw new DomainError('ValidationError');
          const match = header('if-match');
          if (operation['x-if-match'] && !/^"v[1-9][0-9]*"$/.test(match))
            throw new DomainError(match ? 'ValidationError' : 'PreconditionRequired');
          let result: Result;
          const op = operation.operationId;
          if (op.startsWith('admin.identity.')) {
            if (op === 'admin.identity.csrf') {
              const r = await identity.csrf(browserProof);
              for (const c of r.cookies) reply.header('set-cookie', c);
              result = { body: r.body };
            } else if (op === 'admin.identity.challenge')
              result = {
                body: await identity.challenge(
                  browserProof,
                  request.body as Schemas['StaffLoginRequest'],
                ),
              };
            else if (op === 'admin.identity.verify') {
              const r = await identity.verify(
                browserProof,
                request.body as Schemas['StaffVerifyRequest'],
              );
              reply.header('set-cookie', r.cookies);
              result = { body: r.body };
            } else if (op === 'admin.identity.logout') {
              const r = await identity.logout(browserProof);
              reply.header('set-cookie', r.cookies);
              result = { body: r.body };
            } else result = { body: await identity.session(browserProof) };
          } else if (op === 'admin.media.finalize') {
            const context = await writeTransaction(db, (tx) =>
              authorize(tx, security, browserProof, operation['x-capabilities'], true),
            );
            result = {
              body: await media.finalize(
                context.actor,
                request.params['id']!,
                request.body as Schemas['UploadFinalize'],
                (work) =>
                  writeTransaction(db, async (tx) => {
                    const current = await authorize(
                      tx,
                      security,
                      browserProof,
                      operation['x-capabilities'],
                      true,
                    );
                    const r = await idempotent(
                      tx,
                      security.key,
                      current.principalId,
                      op,
                      header('idempotency-key'),
                      { params: request.params, body: request.body },
                      async () => {
                        const body = await work(tx);
                        if (outputValidator && !outputValidator(body))
                          throw new Error('Response contract failure');
                        return body;
                      },
                    );
                    if (r.replayed) reply.header('Idempotency-Replayed', 'true');
                    return r.value;
                  }),
              ),
            };
          } else if (path.startsWith('/api/v1/storefront/')) {
            const publicRatePolicy = publicTrafficRateLimitPolicy(request.method, op);
            await rateLimit(
              db,
              security.key,
              publicRatePolicy.scope,
              browserProof.network,
              publicRatePolicy.maximum,
            );
            if (op === 'storefront.errors.events')
              await rateLimit(db, security.key, 'public.errors', browserProof.network, 60);
            const cartToken = cart.tokenFromCookie(browserProof.cookie, security.publicOrigin);
            const wishlistToken = wishlist.tokenFromCookie(
              browserProof.cookie,
              security.publicOrigin,
            );
            const idempotencyKey = header('idempotency-key');
            const expectedVersion = match ? match.slice(2, -1) : undefined;
            if (unsafe && browserProof.origin !== security.publicOrigin)
              throw new DomainError('PermissionDenied');
            if (
              op.startsWith('storefront.cart.') ||
              op.startsWith('storefront.checkout.') ||
              op.startsWith('storefront.shipping.')
            )
              reply.header('Cache-Control', 'no-store');

            if (
              op.startsWith('storefront.customer.') ||
              op === 'storefront.customer.session' ||
              op.startsWith('storefront.wishlist.') ||
              op.startsWith('storefront.back-in-stock.') ||
              op.startsWith('storefront.customer-review.')
            )
              reply.header('Cache-Control', 'no-store');
            if (op === 'storefront.feature-flags.evaluate')
              reply.header('Cache-Control', 'private,no-store');

            if (op === 'storefront.feature-flags.evaluate') {
              const subject = featureFlags.ensureFeatureSubject(
                browserProof.cookie,
                security.publicOrigin,
              );
              if (subject.cookies.length) reply.header('set-cookie', subject.cookies);
              result = await writeTransaction(db, async (tx) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                return {
                  body: await featureFlags.evaluateFlags(
                    tx,
                    config.environment,
                    security.key,
                    {
                      sessionId: subject.sessionId,
                      anonymousId: subject.anonymousId,
                      customerId: account?.customerId ?? null,
                    },
                    query,
                  ),
                };
              });
            } else if (op === 'storefront.customer.otp.request') {
              const mobile = customerAuth.normalizeIranMobile(
                (request.body as Schemas['CustomerOtpRequest']).mobile,
              );
              await rateLimit(
                db,
                security.key,
                'customer.otp.request.network',
                browserProof.network,
                20,
              );
              await rateLimit(db, security.key, 'customer.otp.request.global', 'all', 500);
              const created = await writeTransaction(db, (tx) =>
                customerAuth.createOtpChallenge(tx, security.key, mobile),
              );
              try {
                const selectedTemplate =
                  config.customerOtp.mode === 'kavenegar'
                    ? await readTransaction(db, (tx) => smsManagement.otpProviderTemplate(tx))
                    : null;
                await deliverCustomerOtp(
                  config.customerOtp,
                  config.sms,
                  created.mobile,
                  created.code,
                  selectedTemplate,
                );
              } catch (error) {
                await writeTransaction(db, (tx) =>
                  customerAuth.invalidateOtpChallenge(tx, created.view.challengeId),
                );
                throw error;
              }
              result = {
                body: {
                  ...created.view,
                  developmentCode: config.customerOtp.mode === 'development' ? created.code : null,
                },
              };
            } else if (op === 'storefront.customer.otp.verify') {
              await rateLimit(
                db,
                security.key,
                'customer.otp.verify.network',
                browserProof.network,
                60,
              );
              const acquisitionSubject = featureFlags.ensureFeatureSubject(
                browserProof.cookie,
                security.publicOrigin,
              );
              const verified = await writeTransaction(db, async (tx) => {
                const outcome = await customerAuth.verifyOtpChallenge(
                  tx,
                  security.key,
                  (request.body as Schemas['CustomerOtpVerify']).challengeId,
                  (request.body as Schemas['CustomerOtpVerify']).code,
                );
                const merged =
                  outcome.ok &&
                  (await wishlist.mergeAnonymousIntoCustomer(
                    tx,
                    security.key,
                    wishlistToken,
                    outcome.account.customerId,
                  ));
                return { outcome, merged };
              });
              if (!verified.outcome.ok) throw new DomainError('AuthenticationRequired');
              const verifiedAccount = verified.outcome.account;
              if (verified.outcome.newlyRegistered) {
                try {
                  await writeTransaction(db, (tx) =>
                    recordCustomerSignupAttribution(
                      tx,
                      verifiedAccount.customerId,
                      acquisitionSubject.sessionId,
                    ),
                  );
                } catch {
                  // Attribution is nonblocking after a successful, committed OTP verification.
                }
              }
              const sessionCookies = [
                customerAuth.sessionCookie(verified.outcome.token, security.publicOrigin),
                ...acquisitionSubject.cookies,
              ];
              if (verified.merged)
                sessionCookies.push(wishlist.clearedWishlistCookie(security.publicOrigin));
              reply.header('set-cookie', sessionCookies);
              result = { body: verified.outcome.account };
            } else if (op === 'storefront.customer.session') {
              result = await writeTransaction(db, async (tx) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                if (!account) throw new DomainError('AuthenticationRequired');
                return { body: account };
              });
            } else if (op === 'storefront.customer.logout') {
              await writeTransaction(db, (tx) =>
                customerAuth.logoutSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                ),
              );
              reply.header('set-cookie', customerAuth.clearedSessionCookie(security.publicOrigin));
              reply.status(204);
              result = { body: null };
            } else if (op === 'storefront.customer.order.reorder') {
              const reordered = await writeTransaction(db, async (tx) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                if (!account) throw new DomainError('AuthenticationRequired');
                const orderId = request.params['id']!;
                const nextCartToken = cart.creationToken(
                  security.key,
                  'reorder:' + account.customerId + ':' + orderId + ':' + idempotencyKey,
                );
                const run = async () => {
                  const lines = await customerAuth.orderReorderLines(
                    tx,
                    account.customerId,
                    orderId,
                  );
                  const value = await cart.rebuildCartFromOrder(
                    tx,
                    security.key,
                    nextCartToken,
                    lines,
                  );
                  return {
                    body: value.cart
                      ? {
                          ...value,
                          cart: await cart.withMedia(tx, value.cart, security.mediaOrigin),
                        }
                      : value,
                  };
                };
                const idempotentResult = await idempotent(
                  tx,
                  security.key,
                  account.customerId,
                  op,
                  idempotencyKey,
                  { params: request.params },
                  run,
                  status,
                  'customer',
                );
                if (idempotentResult.replayed) reply.header('Idempotency-Replayed', 'true');
                return { value: idempotentResult.value, token: nextCartToken };
              });
              if (reordered.value.body.cart)
                reply.header('set-cookie', cart.cartCookie(reordered.token, security.publicOrigin));
              result = reordered.value;
            } else if (
              op === 'storefront.customer.profile' ||
              op === 'storefront.customer.address.list' ||
              op === 'storefront.customer.address.create' ||
              op === 'storefront.customer.address.update' ||
              op === 'storefront.customer.address.delete' ||
              op === 'storefront.customer.order.list' ||
              op === 'storefront.customer.session.list' ||
              op === 'storefront.customer.session.revoke'
            ) {
              const execute = async (tx: TransactionContext) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                if (!account) throw new DomainError('AuthenticationRequired');
                if (op === 'storefront.customer.profile')
                  return {
                    body: await customerAuth.updateAccount(
                      tx,
                      account.customerId,
                      request.body as Schemas['CustomerAccountPatch'],
                    ),
                  };
                if (op === 'storefront.customer.address.list')
                  return {
                    body: await customerAuth.listAddresses(tx, account.customerId),
                  };
                if (op === 'storefront.customer.address.create')
                  return {
                    body: await customerAuth.createAddress(
                      tx,
                      account.customerId,
                      request.body as Schemas['CustomerAddressWrite'],
                    ),
                  };
                if (op === 'storefront.customer.address.update')
                  return {
                    body: await customerAuth.updateAddress(
                      tx,
                      account.customerId,
                      request.params['id']!,
                      expectedVersion,
                      request.body as Schemas['CustomerAddressWrite'],
                    ),
                  };
                if (op === 'storefront.customer.address.delete')
                  return {
                    body: await customerAuth.archiveAddress(
                      tx,
                      account.customerId,
                      request.params['id']!,
                      expectedVersion,
                    ),
                  };
                if (op === 'storefront.customer.session.list')
                  return {
                    body: await customerAuth.listSessions(
                      tx,
                      security.key,
                      browserProof.cookie,
                      security.publicOrigin,
                      account.customerId,
                    ),
                  };
                if (op === 'storefront.customer.session.revoke')
                  return {
                    body: await customerAuth.revokeSession(
                      tx,
                      security.key,
                      browserProof.cookie,
                      security.publicOrigin,
                      account.customerId,
                      request.params['id']!,
                    ),
                  };
                return {
                  body: await customerAuth.accountOrders(tx, account.customerId),
                };
              };
              result = unsafe
                ? await writeTransaction(db, async (tx) => {
                    const account = await customerAuth.authenticateSession(
                      tx,
                      security.key,
                      browserProof.cookie,
                      security.publicOrigin,
                    );
                    if (!account) throw new DomainError('AuthenticationRequired');
                    const r = await idempotent(
                      tx,
                      security.key,
                      account.customerId,
                      op,
                      idempotencyKey,
                      { params: request.params, body: request.body, match },
                      () => execute(tx),
                      status,
                      'customer',
                    );
                    if (r.replayed) reply.header('Idempotency-Replayed', 'true');
                    return r.value;
                  })
                : await writeTransaction(db, execute);
            } else if (op.startsWith('storefront.customer-review.')) {
              const execute = async (tx: TransactionContext, customerId: string) => {
                if (op === 'storefront.customer-review.list')
                  return { body: await reviews.customerReviewSummary(tx, customerId) };
                const productId = request.params['id']!;
                if (op === 'storefront.customer-review.get')
                  return { body: await reviews.customerReview(tx, customerId, productId) };
                if (op === 'storefront.customer-review.submit')
                  return {
                    body: await reviews.submitCustomerReview(
                      tx,
                      customerId,
                      productId,
                      request.body as Schemas['CustomerReviewWrite'],
                    ),
                  };
                throw new DomainError('ResourceNotFound');
              };
              result = await writeTransaction(db, async (tx) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                if (!account) throw new DomainError('AuthenticationRequired');
                if (!unsafe) return execute(tx, account.customerId);
                const mutation = await idempotent(
                  tx,
                  security.key,
                  account.customerId,
                  op,
                  idempotencyKey,
                  { params: request.params, body: request.body },
                  () => execute(tx, account.customerId),
                  status,
                  'customer',
                );
                if (mutation.replayed) reply.header('Idempotency-Replayed', 'true');
                return mutation.value;
              });
            } else if (op.startsWith('storefront.back-in-stock.')) {
              const execute = async (tx: TransactionContext) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                if (!account) throw new DomainError('AuthenticationRequired');

                if (op === 'storefront.back-in-stock.list')
                  return {
                    body: await backInStock.listSubscriptions(tx, account.customerId),
                  };

                if (op === 'storefront.back-in-stock.subscribe')
                  return {
                    body: await backInStock.subscribe(
                      tx,
                      account.customerId,
                      request.body as Schemas['BackInStockSubscriptionWrite'],
                    ),
                  };

                if (op === 'storefront.back-in-stock.cancel') {
                  await backInStock.cancelSubscription(
                    tx,
                    account.customerId,
                    request.params['id']!,
                  );
                  return {
                    body: await backInStock.listSubscriptions(tx, account.customerId),
                  };
                }

                throw new DomainError('ResourceNotFound');
              };

              result = unsafe
                ? await writeTransaction(db, async (tx) => {
                    const account = await customerAuth.authenticateSession(
                      tx,
                      security.key,
                      browserProof.cookie,
                      security.publicOrigin,
                    );
                    if (!account) throw new DomainError('AuthenticationRequired');
                    const mutation = await idempotent(
                      tx,
                      security.key,
                      account.customerId,
                      op,
                      idempotencyKey,
                      { params: request.params, body: request.body },
                      () => execute(tx),
                      status,
                      'customer',
                    );
                    if (mutation.replayed) reply.header('Idempotency-Replayed', 'true');
                    return mutation.value;
                  })
                : await writeTransaction(db, execute);
            } else if (op.startsWith('storefront.wishlist.')) {
              const wishlistResult = await writeTransaction(db, async (tx) => {
                const account = await customerAuth.authenticateSession(
                  tx,
                  security.key,
                  browserProof.cookie,
                  security.publicOrigin,
                );
                let clearAnonymousCookie = false;
                if (account && wishlistToken)
                  clearAnonymousCookie = await wishlist.mergeAnonymousIntoCustomer(
                    tx,
                    security.key,
                    wishlistToken,
                    account.customerId,
                  );

                if (op === 'storefront.wishlist.add') {
                  const saved = await wishlist.addProduct(
                    tx,
                    security.key,
                    account ? null : wishlistToken,
                    account?.customerId ?? null,
                    (request.body as Schemas['WishlistItemWrite']).productId,
                  );
                  return {
                    view: await storefront.wishlistView(
                      tx,
                      saved.version,
                      saved.productIds,
                      security,
                    ),
                    setCookie:
                      !account && saved.created && saved.token
                        ? wishlist.wishlistCookie(saved.token, security.publicOrigin)
                        : clearAnonymousCookie
                          ? wishlist.clearedWishlistCookie(security.publicOrigin)
                          : null,
                  };
                }

                if (op === 'storefront.wishlist.remove') {
                  const saved = await wishlist.removeProduct(
                    tx,
                    security.key,
                    account ? null : wishlistToken,
                    account?.customerId ?? null,
                    request.params['id']!,
                  );
                  return {
                    view: await storefront.wishlistView(
                      tx,
                      saved.version,
                      saved.productIds,
                      security,
                    ),
                    setCookie: clearAnonymousCookie
                      ? wishlist.clearedWishlistCookie(security.publicOrigin)
                      : null,
                  };
                }

                const saved = await wishlist.readWishlist(
                  tx,
                  security.key,
                  account ? null : wishlistToken,
                  account?.customerId ?? null,
                );
                return {
                  view: await storefront.wishlistView(
                    tx,
                    saved.version,
                    saved.productIds,
                    security,
                  ),
                  setCookie: clearAnonymousCookie
                    ? wishlist.clearedWishlistCookie(security.publicOrigin)
                    : null,
                };
              });
              if (wishlistResult.setCookie) reply.header('set-cookie', wishlistResult.setCookie);
              result = { body: wishlistResult.view };
            } else if (op === 'storefront.cart.ensure') {
              const requestedToken = cartToken ?? cart.creationToken(security.key, idempotencyKey);
              const ensured = await writeTransaction(db, async (tx) => {
                const value = await cart.ensureAnonymousCart(
                  tx,
                  security.key,
                  requestedToken,
                  cart.creationToken(security.key, requestedToken + ':' + idempotencyKey),
                );
                return {
                  ...value,
                  cart: await cart.withMedia(tx, value.cart, security.mediaOrigin),
                };
              });
              reply.header('set-cookie', cart.cartCookie(ensured.token, security.publicOrigin));
              result = { body: ensured.cart };
            } else if (op === 'storefront.shipping.select') {
              if (!cartToken) throw new DomainError('ResourceNotFound');
              const selection = request.body as Schemas['ShippingSelectionWrite'];
              const prepared = await readTransaction(db, (tx) =>
                shipping.prepareSelection(
                  tx,
                  security.key,
                  cartToken,
                  request.params['id']!,
                  security.mediaOrigin,
                  selection.rateId,
                ),
              );
              const quoted = await shipping.quoteSelection(
                prepared,
                tapin,
                selection.quotedAmountIrr,
              );
              result = await writeTransaction(db, async (tx) => {
                const owner = await cart.ownedCart(tx, security.key, cartToken, false);
                const idempotentResult = await idempotent(
                  tx,
                  security.key,
                  owner.id,
                  op,
                  idempotencyKey,
                  { params: request.params, body: request.body, match },
                  () =>
                    shipping.commitSelection(
                      tx,
                      security.key,
                      cartToken,
                      request.params['id']!,
                      expectedVersion,
                      quoted,
                      config.checkout.taxBps,
                    ),
                  status,
                  'cart',
                );
                if (idempotentResult.replayed) reply.header('Idempotency-Replayed', 'true');
                return { body: idempotentResult.value };
              });
            } else if (
              op === 'storefront.cart.add' ||
              op === 'storefront.cart.quantity' ||
              op === 'storefront.cart.remove' ||
              op === 'storefront.checkout.start' ||
              op === 'storefront.checkout.refresh' ||
              op === 'storefront.checkout.order'
            ) {
              if (!cartToken) throw new DomainError('ResourceNotFound');
              const measurementSubject =
                op === 'storefront.checkout.start' || op === 'storefront.checkout.order'
                  ? featureFlags.ensureFeatureSubject(browserProof.cookie, security.publicOrigin)
                  : null;
              result = await writeTransaction(db, async (tx) => {
                // Ownership survives conversion so committed results can be replayed.
                // Each mutation still enforces active-cart eligibility inside run().
                const owner = await cart.ownedCart(tx, security.key, cartToken, false);
                const signedIn =
                  op === 'storefront.checkout.start'
                    ? await customerAuth.authenticateSession(
                        tx,
                        security.key,
                        browserProof.cookie,
                        security.publicOrigin,
                      )
                    : null;
                const run = () =>
                  executeCartMutation(
                    tx,
                    security.key,
                    cartToken,
                    op,
                    request.params['id'] ?? '',
                    expectedVersion,
                    request.body,
                    signedIn?.customerId ?? null,
                    measurementSubject?.sessionId ?? null,
                  );
                const idempotentResult = await idempotent(
                  tx,
                  security.key,
                  owner.id,
                  op,
                  idempotencyKey,
                  { params: request.params, body: request.body, match },
                  run,
                  status,
                  'cart',
                );
                if (idempotentResult.replayed) reply.header('Idempotency-Replayed', 'true');
                if (op === 'storefront.checkout.start') {
                  const started = idempotentResult.value as Schemas['CheckoutAttemptView'];
                  reply.header('set-cookie', [
                    ...(measurementSubject?.cookies ?? []),
                    await checkout.checkoutRecoveryCookie(
                      tx,
                      security.key,
                      started.id,
                      security.publicOrigin,
                    ),
                  ]);
                } else if (measurementSubject?.cookies.length) {
                  reply.header('set-cookie', measurementSubject.cookies);
                }
                const value =
                  op === 'storefront.cart.add' ||
                  op === 'storefront.cart.quantity' ||
                  op === 'storefront.cart.remove'
                    ? await cart.withMedia(
                        tx,
                        idempotentResult.value as Schemas['CartView'],
                        security.mediaOrigin,
                      )
                    : idempotentResult.value;
                return { body: value };
              });
            } else if (op === 'storefront.search.event') {
              const event = request.body as Schemas['SearchEventWrite'];
              result = await writeTransaction(db, async (tx) => {
                await search.recordSearchEvent(tx, event);
                return { body: { accepted: true } };
              });
            } else if (
              op === 'storefront.analytics.events' ||
              op === 'storefront.rum.events' ||
              op === 'storefront.errors.events'
            ) {
              result = await executeStorefrontTelemetry(
                op,
                request.body,
                reply,
                db,
                security,
                browserProof,
              );
            } else if (op === 'storefront.shipping.options') {
              reply.header('cache-control', 'no-store');
              if (!cartToken) throw new DomainError('ResourceNotFound');
              const prepared = await readTransaction(db, (tx) =>
                shipping.prepareOptions(
                  tx,
                  security.key,
                  cartToken,
                  request.params['id']!,
                  security.mediaOrigin,
                ),
              );
              result = {
                body: {
                  items: (await shipping.quotePreparedOptions(prepared, tapin)).map(
                    (item) => item.option,
                  ),
                },
              };
            } else
              result = await readTransaction(db, async (tx) => {
                if (op === 'storefront.cart.get') {
                  if (!cartToken) throw new DomainError('ResourceNotFound');
                  const value = await cart.readCart(tx, security.key, cartToken);
                  return {
                    body: await cart.withMedia(tx, value, security.mediaOrigin),
                  };
                }
                if (op === 'storefront.checkout.paymentResult') {
                  return {
                    body: await readPaymentRecovery(
                      tx,
                      config,
                      security,
                      browserProof.cookie,
                      request.params['id']!,
                    ),
                  };
                }
                if (op === 'storefront.checkout.result') {
                  reply.header('cache-control', 'no-store');
                  return {
                    body: await checkout.getCheckoutOrderResult(
                      tx,
                      security.key,
                      browserProof.cookie,
                      security.publicOrigin,
                      request.params['id']!,
                    ),
                  };
                }
                if (op === 'storefront.checkout.get') {
                  if (!cartToken) throw new DomainError('ResourceNotFound');
                  return {
                    body: await checkout.getCheckout(
                      tx,
                      security.key,
                      cartToken,
                      request.params['id']!,
                    ),
                  };
                }
                if (op === 'storefront.geo.provinces') {
                  reply.header(
                    'cache-control',
                    'public, max-age=86400, stale-while-revalidate=604800',
                  );
                  return { body: await geo.listProvinces(tx) };
                }
                if (op === 'storefront.geo.cities') {
                  reply.header(
                    'cache-control',
                    'public, max-age=86400, stale-while-revalidate=604800',
                  );
                  return {
                    body: await geo.listCities(tx, request.params['provinceId']!),
                  };
                }
                if (op === 'storefront.route') {
                  if (typeof query['path'] !== 'string') throw new DomainError('ValidationError');
                  return { body: await storefront.resolveRoute(tx, query['path']) };
                }
                if (op === 'storefront.navigation')
                  return { body: await storefront.navigation(tx) };
                if (op === 'storefront.catalog.categories') {
                  reply.header('cache-control', 'public, max-age=60, stale-while-revalidate=300');
                  return { body: await storefront.categoryDirectory(tx, security) };
                }
                if (op === 'storefront.content.article.list')
                  return { body: await contentWorkflow.articlePage(tx, query, security) };
                if (op === 'storefront.content.article.get')
                  return {
                    body: await contentWorkflow.articleDetail(
                      tx,
                      request.params['slug']!,
                      security,
                    ),
                  };
                if (op === 'storefront.content.sitemap')
                  return { body: await contentWorkflow.sitemap(tx) };
                if (op === 'storefront.home')
                  return { body: await storefront.homePage(tx, security) };
                if (op === 'storefront.collection')
                  return {
                    body: await storefront.collectionPage(
                      tx,
                      request.params['id']!,
                      security,
                      query['page'] as number | undefined,
                    ),
                  };
                if (op === 'storefront.seo.sitemap.summary')
                  return { body: await storefront.sitemapSummary(tx) };
                if (op === 'storefront.seo.sitemap.routes') {
                  const kind = query['kind'];
                  if (kind !== 'product' && kind !== 'category' && kind !== 'brand')
                    throw new DomainError('ValidationError');
                  const page = typeof query['page'] === 'number' ? query['page'] : undefined;
                  const pageSize =
                    typeof query['pageSize'] === 'number' ? query['pageSize'] : undefined;
                  return {
                    body: await storefront.sitemapRoutePage(tx, kind, page, pageSize),
                  };
                }
                if (op === 'storefront.product')
                  return {
                    body: await storefront.productPage(
                      tx,
                      request.params['id']!,
                      security,
                      query['selectedSkuId'] as string | undefined,
                    ),
                  };
                if (op === 'storefront.product.reviews')
                  return {
                    body: await reviews.publicReviews(
                      tx,
                      request.params['id']!,
                      query['page'] as number | undefined,
                      query['pageSize'] as number | undefined,
                    ),
                  };
                if (op === 'storefront.search.topKeywords') {
                  reply.header('cache-control', 'public, max-age=60, stale-while-revalidate=300');
                  return { body: await search.topSearchKeywords(tx) };
                }
                if (op === 'storefront.search.suggestions') {
                  const disabled = await featureFlags.operationalKillSwitchActive(
                    tx,
                    'ops.kill.storefront.search_autocomplete',
                  );
                  return {
                    body: disabled
                      ? {
                          normalizedQuery: '',
                          keywords: [],
                          products: [],
                          categories: [],
                          brands: [],
                        }
                      : await search.searchSuggestions(
                          tx,
                          typeof query['q'] === 'string' ? query['q'] : '',
                          query['limitPerKind'] as number | undefined,
                        ),
                  };
                }
                if (op === 'storefront.search.products')
                  return {
                    body: await storefront.searchPage(
                      tx,
                      typeof query['q'] === 'string' ? query['q'] : '',
                      security,
                      query['page'] as number | undefined,
                      query['pageSize'] as number | undefined,
                      query['sort'] as
                        'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' | undefined,
                      query['brandId'] as string | undefined,
                      query['categoryId'] as string | undefined,
                      query['minPriceIrr'] as string | undefined,
                      query['maxPriceIrr'] as string | undefined,
                      query['availability'] === 'inStock',
                    ),
                  };
                if (op === 'storefront.category')
                  return {
                    body: await storefront.categoryPage(
                      tx,
                      request.params['id']!,
                      security,
                      query['page'] as number | undefined,
                      query['pageSize'] as number | undefined,
                      query['sort'] as
                        'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' | undefined,
                      query['brandId'] as string | undefined,
                      query['minPriceIrr'] as string | undefined,
                      query['maxPriceIrr'] as string | undefined,
                      query['availability'] === 'inStock',
                    ),
                  };
                if (op === 'storefront.brand')
                  return {
                    body: await storefront.brandPage(
                      tx,
                      request.params['id']!,
                      security,
                      query['page'] as number | undefined,
                      query['pageSize'] as number | undefined,
                      query['sort'] as
                        'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' | undefined,
                      query['minPriceIrr'] as string | undefined,
                      query['maxPriceIrr'] as string | undefined,
                      query['availability'] === 'inStock',
                    ),
                  };
                throw new DomainError('ResourceNotFound');
              });
          } else {
            if (unsafe)
              await rateLimit(db, security.key, 'staff.network', browserProof.network, 1000);
            result = await writeTransaction(db, async (tx) => {
              const context = await authorize(
                tx,
                security,
                browserProof,
                operation['x-capabilities'],
                unsafe,
              );
              const run = async () => {
                const value = await dispatch(
                  tx,
                  context,
                  op,
                  request.params['id'] ?? '',
                  request.params['usageId'] ?? '',
                  match ? match.slice(2, -1) : undefined,
                  request.body,
                  query,
                );
                value.body = canonicalResponse(value.body);
                if (outputValidator && !outputValidator(value.body))
                  throw new Error('Response contract failure');
                return value;
              };
              if (!unsafe) return run();
              const r = await idempotent(
                tx,
                security.key,
                context.principalId,
                op,
                header('idempotency-key'),
                { params: request.params, body: request.body, match },
                run,
                status,
              );
              if (r.replayed) reply.header('Idempotency-Replayed', 'true');
              return r.value;
            });
          }
          const response = canonicalResponse(result.body);
          if (outputValidator && !outputValidator(response))
            throw new Error('Response contract failure');
          if (response && typeof response === 'object') {
            const root = response as Record<string, unknown>;
            const version = root['version'] ?? root['metadataVersion'];
            if (typeof version === 'string') reply.header('ETag', '"v' + version + '"');
            if (status === 201 && typeof root['id'] === 'string') {
              const base =
                operation.operationId === 'admin.sku.create'
                  ? '/api/v1/admin/skus'
                  : path.replaceAll(
                      '{id}',
                      request.params && typeof request.params === 'object' && 'id' in request.params
                        ? String(request.params.id)
                        : '',
                    );
              reply.header('Location', base + '/' + root['id']);
            }
          }
          if (result.ownerVersion) reply.header('X-Owner-Version', result.ownerVersion);
          return reply.status(status).send(response);
        },
      });
    }
  instance.addContentTypeParser(
    ['image/png', 'image/jpeg', 'image/webp'],
    { parseAs: 'buffer', bodyLimit: 10485760 },
    (_request, body, done) => done(null, body),
  );
  instance.put<{ Params: { id: string } }>(
    '/api/v1/admin/media/:id/source',
    { bodyLimit: 10485760 },
    async (request, reply) => {
      const context = await writeTransaction(db, (tx) =>
        authorize(tx, security, proof(request), ['media.upload'], true),
      );
      if (!Buffer.isBuffer(request.body)) throw new DomainError('ValidationError');
      return reply.send(
        // Upload bytes are authorized and validated by exact size, MIME and image signature in media.upload.
        // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
        await media.upload(
          context.actor,
          request.params.id,
          request.body,
          request.headers['content-type'] ?? '',
        ),
      );
    },
  );
  instance.get<{ Params: { id: string; manifest: string; profile: string } }>(
    '/api/v1/media/:id/:manifest/:profile',
    async (request, reply) => {
      const { id, manifest, profile } = request.params;
      if (!/^[1-9][0-9]{0,18}$/.test(manifest) || !validPublicMediaProfile(profile))
        throw new DomainError('ResourceNotFound');
      const r = await media.derivative(id, manifest, profile);
      return reply
        .header('Cache-Control', 'public,max-age=31536000,immutable')
        .type(r.mimeType)
        .send(r.bytes);
    },
  );
  return { close: () => media.close() };
}
