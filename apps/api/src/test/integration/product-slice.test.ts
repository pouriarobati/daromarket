import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { sql } from 'kysely';
import sharp from 'sharp';
type HTTPMethods = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { provisionReferences } from '../../workflows/provision.js';
import { provisionStaff, disableStaff } from '../../modules/identity/application.js';
import { totp } from '../../modules/identity/crypto.js';
import { permissions } from '../../modules/identity/permissions.js';
import type { Schemas } from '../../foundation/records.js';
import { createQueueRuntime } from '../../foundation/jobs.js';
import { mediaApplication } from '../../modules/media/application.js';
import { startOutbox, claimDeliveries, consumeDelivery } from '../../foundation/outbox.js';
import { sweepExpiredUploads } from '../../modules/media/application.js';
import { readTransaction, serviceActor, writeTransaction } from '../../foundation/transaction.js';
import { createProduct } from '../../modules/catalog/application.js';
import { appendEvent } from '../../foundation/records.js';
import { parseStrictJson } from '../../http/json.js';
import {
  getCheckoutOrderResult,
  revokeCheckoutRecoveryProof,
} from '../../modules/checkout/application.js';
import {
  createOtpChallenge,
  verifyOtpChallenge,
  sessionCookie,
} from '../../modules/customer-auth/application.js';
import { processDueHomeTemplatePublications } from '../../modules/merchandising/application.js';
import {
  createAttempt as createPaymentAttempt,
  applyProviderEvent,
  applyRefundProviderEvent,
} from '../../modules/payment/application.js';
import { readPaymentRecovery } from '../../modules/payment/recovery-routes.js';

await test(
  'real staff → active catalog → S3/Sharp worker → current public facts',
  { timeout: 120000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const db = database.db;
    await provisionReferences(db, security.publicOrigin);
    async function resetHomepageFixture() {
      const template = (
        await sql<{ id: string; draft_revision_id: string }>`select id,draft_revision_id
          from home_template where code='homepage' for update`.execute(db)
      ).rows[0]!;
      await sql`delete from home_template_publication_schedule
        where template_id=${template.id}`.execute(db);
      await sql`update home_template
        set published_revision_id=null,version=version+1,updated_at=now(),
          updated_by=null,updated_by_service_code='integration-reset'
        where id=${template.id}`.execute(db);
      await sql`update home_template_revision
        set state='superseded'
        where template_id=${template.id} and state='published' and id<>${template.draft_revision_id}`.execute(
        db,
      );
      await sql`update home_template_revision
        set state='draft',published_at=null,published_by=null
        where id=${template.draft_revision_id}`.execute(db);
      await sql`delete from home_section where revision_id=${template.draft_revision_id}`.execute(
        db,
      );
    }
    await resetHomepageFixture();
    const telemetry = initializeTelemetry(config, 'api');
    const { createHttpApp } = await import('../../http/app.js');
    let queryCount = 0;
    const service = await createHttpApp(config, telemetry, {
      security,
      logger,
      onQuery: () => {
        queryCount++;
      },
    });
    const api = service.app.getHttpAdapter().getInstance();
    const boss = createQueueRuntime(config.database, logger);
    await boss.start();
    const media = mediaApplication(db, config.storage, security);
    const worker = await startOutbox(db, boss, media, logger);
    const suffix = randomUUID().slice(0, 8);
    // Keep fuzzy search isolated from retained fixtures across repeated suite runs.
    const uniqueSearchTerm = 'داروتست' + randomBytes(16).toString('hex');
    const networkAddress = '2001:db8:' + suffix.slice(0, 4) + ':' + suffix.slice(4, 8) + '::1';
    const password = randomBytes(24).toString('base64url');
    const cookies = new Map<string, string>();
    let csrf = '';
    async function request(
      method: HTTPMethods,
      url: string,
      body?: object | string | Buffer,
      version?: string,
      headers: Record<string, string> = {},
    ) {
      const r = await api.inject({
        method,
        url,
        remoteAddress: networkAddress,
        headers: {
          ...(url.startsWith('/api/v1/admin/') ? { origin: security.adminOrigin } : {}),
          cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '),
          'x-csrf-token': csrf,
          'idempotency-key': randomUUID(),
          ...(version ? { 'if-match': '"v' + version + '"' } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...headers,
        },
        ...(body ? { payload: body } : {}),
      });
      const set = r.headers['set-cookie'];
      for (const c of Array.isArray(set) ? set : set ? [set] : []) {
        const [pair] = c.split(';');
        const index = pair!.indexOf('=');
        cookies.set(pair!.slice(0, index), pair!.slice(index + 1));
      }
      return r;
    }
    async function ok<K extends keyof Schemas>(
      _schema: K,
      method: HTTPMethods,
      url: string,
      body?: object,
      version?: string,
      headers: Record<string, string> = {},
    ): Promise<Schemas[K]> {
      const r = await request(method, url, body, version, headers);
      assert.ok(
        r.statusCode >= 200 && r.statusCode < 300,
        method + ' ' + url + ' ' + r.statusCode + ' ' + r.json<{ code?: string }>().code,
      );
      return r.json<Schemas[K]>();
    }
    async function databaseTotpCounter() {
      const time = (await sql<{ time: Date }>`select now() as time`.execute(db)).rows[0]!.time;
      return BigInt(Math.floor(time.getTime() / 30000));
    }
    // Enrollment submits the oldest accepted step (counter - 1) so the later challenge
    // code is strictly newer. provisionStaff hashes the password before reading the
    // database clock, so do not enroll within the last seconds of a 30 s step.
    async function enrollmentTotpCounter() {
      const time = (await sql<{ time: Date }>`select now() as time`.execute(db)).rows[0]!.time;
      const remaining = 30000 - (time.getTime() % 30000);
      if (remaining < 5000) await delay(remaining + 100);
      return databaseTotpCounter();
    }
    async function login(caps: string[]) {
      cookies.clear();
      csrf = '';
      const seed = randomBytes(20),
        identifier = 'test-' + randomUUID().slice(0, 16);
      const enrollmentCounter = await enrollmentTotpCounter();
      const principal = await provisionStaff(db, security, {
        identifier,
        displayName: 'Isolated test operator',
        password,
        totpSeed: seed,
        enrollmentCode: totp(seed, enrollmentCounter - 1n),
        roles: [],
        additionalCapabilities: caps,
        grantScope: [],
        reason: 'Controlled integration fixture',
      });
      csrf = (await ok('CsrfView', 'GET', '/api/v1/admin/identity/csrf')).csrfToken;
      const challenge = await ok(
        'StaffChallengeView',
        'POST',
        '/api/v1/admin/identity/challenges',
        { identifier, password },
      );
      const verified = await request('POST', '/api/v1/admin/identity/challenge-verifications', {
        challengeId: challenge.challengeId,
        totp: totp(seed, await databaseTotpCounter()),
      });
      assert.equal(verified.statusCode, 200, 'MFA verification');
      assert.match(String(verified.headers['set-cookie']), /Secure; HttpOnly; SameSite=Strict/);
      csrf = (await ok('CsrfView', 'GET', '/api/v1/admin/identity/csrf')).csrfToken;
      assert.equal(
        (
          await request('POST', '/api/v1/admin/identity/challenge-verifications', {
            challengeId: challenge.challengeId,
            totp: totp(seed, await databaseTotpCounter()),
          })
        ).statusCode,
        403,
        'Consumed preauthentication cannot replay MFA',
      );
      return principal;
    }
    try {
      assert.equal((await request('GET', '/api/v1/admin/products')).statusCode, 401);
      const principal = await login([...permissions]);
      const initialAnalytics = await ok(
        'AnalyticsDashboard',
        'GET',
        '/api/v1/admin/reporting/analytics',
      );
      const initialMarketing = await ok(
        'MarketingDashboard',
        'GET',
        '/api/v1/admin/reporting/marketing',
      );
      assert.ok(Number.isInteger(initialAnalytics.productsTotal));
      assert.ok(Number.isInteger(initialAnalytics.availableUnits));
      assert.ok(Number.isInteger(initialMarketing.activeBrands));
      assert.ok(Number.isInteger(initialMarketing.discoverableProducts));

      await t.test('staff and role access-control lifecycle', async () => {
        const actorAdminId = (
          await sql<{
            id: string;
          }>`select id from admin_user where principal_id=${principal}`.execute(db)
        ).rows[0]!.id;
        for (const code of permissions)
          await sql`insert into admin_grant_scope(admin_user_id,permission_id,actor_service_code)
            select ${actorAdminId},id,'integration-access-scope' from permission where code=${code}
            on conflict(admin_user_id,permission_id) do nothing`.execute(db);

        const initialStaff = await ok(
          'StaffAccessViewPage',
          'GET',
          '/api/v1/admin/staff?limit=100',
        );
        assert.ok(initialStaff.items.some((item) => item.principalId === principal));

        const role = await ok('AdminRoleView', 'POST', '/api/v1/admin/roles', {
          code: 'integration-' + randomUUID().slice(0, 8),
          name: 'Integration access role',
          capabilities: ['catalog.product.read'],
          reason: 'Verify bounded role lifecycle',
        });
        assert.deepEqual(role.capabilities, ['catalog.product.read']);

        const targetSeed = randomBytes(20);
        const targetPrincipal = await provisionStaff(db, security, {
          identifier: 'target-' + randomUUID().slice(0, 16),
          displayName: 'Access target',
          password,
          totpSeed: targetSeed,
          enrollmentCode: totp(targetSeed, (await enrollmentTotpCounter()) - 1n),
          roles: [],
          additionalCapabilities: ['staff.read'],
          grantScope: [],
          reason: 'Access-control integration target',
        });
        const afterProvision = await ok(
          'StaffAccessViewPage',
          'GET',
          '/api/v1/admin/staff?limit=100',
        );
        const target = afterProvision.items.find((item) => item.principalId === targetPrincipal);
        assert.ok(target);

        const assigned = await ok(
          'StaffAccessView',
          'PUT',
          '/api/v1/admin/staff/' + target.id + '/roles',
          { roleIds: [role.id], reason: 'Verify role assignment' },
          target.version,
        );
        assert.deepEqual(
          assigned.roles.map((item) => item.id),
          [role.id],
        );
        assert.deepEqual(assigned.capabilities, ['catalog.product.read']);

        const disabled = await ok(
          'StaffAccessView',
          'POST',
          '/api/v1/admin/staff/' + target.id + '/disable',
          { reason: 'Verify staff disable and session revocation' },
          assigned.version,
        );
        assert.equal(disabled.status, 'disabled');

        const retired = await ok(
          'AdminRoleView',
          'POST',
          '/api/v1/admin/roles/' + role.id + '/retire',
          { reason: 'Verify safe role retirement' },
          role.version,
        );
        assert.equal(retired.status, 'retired');
      });
      const analyticsSessionId = randomUUID();
      const analyticsEvents = [
        {
          eventId: randomUUID(),
          sessionId: analyticsSessionId,
          eventType: 'page_view',
          resourceId: null,
          path: '/integration-analytics',
          properties: { route: '/integration-analytics' },
          occurredAt: new Date().toISOString(),
        },
        {
          eventId: randomUUID(),
          sessionId: analyticsSessionId,
          eventType: 'promotion_impression',
          resourceId: randomUUID(),
          path: '/integration-analytics',
          properties: { context: 'integration' },
          occurredAt: new Date().toISOString(),
        },
      ] as const;
      const acceptedAnalytics = await ok(
        'StorefrontAnalyticsAccepted',
        'POST',
        '/api/v1/storefront/analytics/events',
        { events: analyticsEvents },
        undefined,
        { origin: security.publicOrigin },
      );
      assert.equal(acceptedAnalytics.accepted, 2);
      const replayedAnalytics = await ok(
        'StorefrontAnalyticsAccepted',
        'POST',
        '/api/v1/storefront/analytics/events',
        { events: analyticsEvents },
        undefined,
        { origin: security.publicOrigin },
      );
      assert.equal(replayedAnalytics.accepted, 0, 'Analytics ingestion is idempotent by eventId');
      const analyticsAfterIngest = await ok(
        'AnalyticsDashboard',
        'GET',
        '/api/v1/admin/reporting/analytics',
      );
      const marketingAfterIngest = await ok(
        'MarketingDashboard',
        'GET',
        '/api/v1/admin/reporting/marketing',
      );
      assert.ok(analyticsAfterIngest.sessions7d >= initialAnalytics.sessions7d + 1);
      assert.ok(marketingAfterIngest.pageViews7d >= initialMarketing.pageViews7d + 1);
      assert.ok(
        marketingAfterIngest.promotionImpressions7d >= initialMarketing.promotionImpressions7d + 1,
      );
      assert.throws(() => parseStrictJson('{"title":"one","ti\\u0074le":"two"}'));
      assert.equal(
        (await request('POST', '/api/v1/admin/products', '{"title":"one","title":"two"}'))
          .statusCode,
        400,
      );
      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/admin/products',
            { title: 'Bad origin', saleChannelMode: 'online_and_in_store' },
            undefined,
            {
              origin: 'https://untrusted.invalid',
            },
          )
        ).statusCode,
        403,
      );
      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/admin/products',
            { title: 'Missing CSRF', saleChannelMode: 'online_and_in_store' },
            undefined,
            {
              'x-csrf-token': '',
            },
          )
        ).statusCode,
        403,
      );
      const rollbackId = randomUUID();
      await assert.rejects(
        writeTransaction(db, async (tx) => {
          const actor = {
            principalId: principal,
            serviceCode: null,
            operationId: randomUUID(),
            requestId: randomUUID(),
          };
          const product = await createProduct(tx, actor, {
            title: 'Rollback ' + rollbackId,
            saleChannelMode: 'online_and_in_store',
          });
          await appendEvent(
            tx,
            actor,
            'catalog.product.updated.v1',
            'Product',
            product.id,
            product.version,
            {
              productId: product.id,
              productVersion: product.version,
              changedFieldCodes: ['title'],
            },
          );
          throw new Error('Injected failure before commit');
        }),
        /Injected failure/,
      );
      assert.equal(
        (
          await sql<{
            n: string;
          }>`select count(*)::text n from product where title=${'Rollback ' + rollbackId}`.execute(
            db,
          )
        ).rows[0]!.n,
        '0',
      );
      const adminCookie = new Map(cookies),
        adminCsrf = csrf;
      let brand = await ok('BrandAdmin', 'POST', '/api/v1/admin/brands', {
        name: 'Integration brand ' + suffix,
      });
      const emptyBrand = await ok('BrandAdmin', 'POST', '/api/v1/admin/brands', {
        name: 'Empty integration brand ' + suffix,
      });
      const categoryList = await request('GET', '/api/v1/admin/categories');
      assert.equal(categoryList.statusCode, 200);
      let category = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Integration category ' + suffix,
        expectedStructureVersion: String(categoryList.headers['x-owner-version']),
      });
      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/admin/categories/' + category.id + '/move',
            {
              parentId: category.id,
              expectedStructureVersion: category.structureVersion,
              oldSiblingIds: [],
              newSiblingIds: [],
              reason: 'Self parent rejected',
            },
            category.version,
          )
        ).statusCode,
        409,
      );
      const namespace = (await ok('RouteNamespaceView', 'GET', '/api/v1/admin/route-namespaces'))
        .items[0]!;
      const brandRoute = await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'brand',
        ownerId: brand.id,
        ownerVersion: brand.version,
        path: '/brand/test-' + suffix + '/',
        reason: 'Test brand route',
      });
      const archivedBrand = await ok(
        'BrandAdmin',
        'POST',
        '/api/v1/admin/brands/' + brand.id + '/archive',
        { reason: 'Archive brand integration' },
        brand.version,
      );
      assert.equal(archivedBrand.status, 'archived');
      const restoredBrand = await ok(
        'BrandAdmin',
        'POST',
        '/api/v1/admin/brands/' + brand.id + '/restore',
        { reason: 'Restore brand integration' },
        archivedBrand.version,
      );
      assert.equal(restoredBrand.status, 'active');
      brand = restoredBrand;
      await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'category',
        ownerId: category.id,
        ownerVersion: category.version,
        path: '/product-category/test-' + suffix + '/',
        reason: 'Test category route',
      });
      category = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + category.id + '/activate',
        { reason: 'Test activation' },
        category.version,
      );
      let cascadeParent = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Cascade parent ' + suffix,
        expectedStructureVersion: category.structureVersion,
      });
      await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'category',
        ownerId: cascadeParent.id,
        ownerVersion: cascadeParent.version,
        path: '/product-category/cascade-parent-' + suffix + '/',
        reason: 'Cascade parent route',
      });
      cascadeParent = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + cascadeParent.id + '/activate',
        { reason: 'Cascade parent activation' },
        cascadeParent.version,
      );
      let cascadeChild = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Cascade child ' + suffix,
        parentId: cascadeParent.id,
        expectedStructureVersion: cascadeParent.structureVersion,
      });
      await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'category',
        ownerId: cascadeChild.id,
        ownerVersion: cascadeChild.version,
        path: '/product-category/cascade-child-' + suffix + '/',
        reason: 'Cascade child route',
      });
      cascadeChild = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + cascadeChild.id + '/activate',
        { reason: 'Cascade child activation' },
        cascadeChild.version,
      );
      const forbiddenGrandchild = await request('POST', '/api/v1/admin/categories', {
        name: 'Forbidden grandchild ' + suffix,
        parentId: cascadeChild.id,
        expectedStructureVersion: cascadeChild.structureVersion,
      });
      assert.equal(forbiddenGrandchild.statusCode, 400);
      assert.equal(
        forbiddenGrandchild.json<{ meta: { reasonCode: string } }>().meta.reasonCode,
        'CategoryDepthExceeded',
      );
      let cascadeSibling = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Cascade sibling ' + suffix,
        parentId: cascadeParent.id,
        expectedStructureVersion: cascadeChild.structureVersion,
      });
      await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'category',
        ownerId: cascadeSibling.id,
        ownerVersion: cascadeSibling.version,
        path: '/product-category/cascade-sibling-' + suffix + '/',
        reason: 'Cascade sibling route',
      });
      cascadeSibling = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + cascadeSibling.id + '/activate',
        { reason: 'Cascade sibling activation' },
        cascadeSibling.version,
      );
      const archivedCascadeParent = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + cascadeParent.id + '/archive',
        { reason: 'Cascade archive integration' },
        cascadeParent.version,
      );
      assert.equal(archivedCascadeParent.status, 'archived');
      assert.equal(
        (await ok('CategoryAdmin', 'GET', '/api/v1/admin/categories/' + cascadeChild.id)).status,
        'archived',
      );
      assert.equal(
        (await ok('CategoryAdmin', 'GET', '/api/v1/admin/categories/' + cascadeSibling.id)).status,
        'archived',
      );
      const inheritedWithoutPrimary = await request('POST', '/api/v1/admin/products', {
        title: 'Inherited without primary ' + suffix,
        saleChannelMode: 'inherit_from_category',
      });
      assert.equal(inheritedWithoutPrimary.statusCode, 400);

      let salePolicyParent = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Sale channel parent ' + suffix,
        saleChannelPolicy: 'in_store_only',
        expectedStructureVersion: archivedCascadeParent.structureVersion,
      });
      await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'category',
        ownerId: salePolicyParent.id,
        ownerVersion: salePolicyParent.version,
        path: '/product-category/sale-channel-parent-' + suffix + '/',
        reason: 'Sale channel parent route',
      });
      salePolicyParent = await ok(
        'CategoryAdmin',
        'POST',
        '/api/v1/admin/categories/' + salePolicyParent.id + '/activate',
        { reason: 'Sale channel parent activation' },
        salePolicyParent.version,
      );
      const salePolicyChild = await ok('CategoryAdmin', 'POST', '/api/v1/admin/categories', {
        name: 'Sale channel child ' + suffix,
        parentId: salePolicyParent.id,
        saleChannelPolicy: 'inherit',
        expectedStructureVersion: salePolicyParent.structureVersion,
      });
      const inheritedProduct = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: 'Inherited sale channel ' + suffix,
        categoryIds: [salePolicyChild.id],
        primaryCategoryId: salePolicyChild.id,
        saleChannelMode: 'inherit_from_category',
      });
      assert.equal(inheritedProduct.saleChannelMode, 'inherit_from_category');
      assert.equal(inheritedProduct.effectiveSaleChannel, 'in_store_only');
      assert.equal(inheritedProduct.saleChannelSource, 'ancestor_category');
      assert.equal(inheritedProduct.saleChannelSourceCategoryId, salePolicyParent.id);

      salePolicyParent = await ok(
        'CategoryAdmin',
        'PATCH',
        '/api/v1/admin/categories/' + salePolicyParent.id,
        { saleChannelPolicy: 'online_and_in_store' },
        salePolicyParent.version,
      );
      const inheritedAfterParentChange = await ok(
        'ProductAdmin',
        'GET',
        '/api/v1/admin/products/' + inheritedProduct.id,
      );
      assert.equal(inheritedAfterParentChange.effectiveSaleChannel, 'online_and_in_store');
      assert.equal(inheritedAfterParentChange.saleChannelSource, 'ancestor_category');

      const globalInheritedProduct = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: 'Global inherited sale channel ' + suffix,
        categoryIds: [category.id],
        primaryCategoryId: category.id,
        saleChannelMode: 'inherit_from_category',
      });
      assert.equal(globalInheritedProduct.effectiveSaleChannel, 'online_and_in_store');
      assert.equal(globalInheritedProduct.saleChannelSource, 'global');

      const importCsv =
        'title,shortDescription,brandId,categoryIds,primaryCategoryId,saleChannelMode\r\n' +
        [
          'Imported ' + suffix,
          'Imported by integration',
          brand.id,
          category.id,
          category.id,
          'online_and_in_store',
        ]
          .map((value) => '"' + value.replaceAll('"', '""') + '"')
          .join(',') +
        '\r\n';
      const importPreview = await ok(
        'ProductImportPreview',
        'POST',
        '/api/v1/admin/data-exchange/products/import/preview',
        { csv: importCsv },
      );
      assert.equal(importPreview.valid, true);
      assert.equal(importPreview.validCount, 1);
      const imported = await ok(
        'ProductImportResult',
        'POST',
        '/api/v1/admin/data-exchange/products/import',
        { csv: importCsv, reason: 'Integration import' },
      );
      assert.equal(imported.count, 1);
      assert.equal(imported.items[0]?.brandId, brand.id);
      const exported = await ok(
        'ProductExportView',
        'GET',
        '/api/v1/admin/data-exchange/products/export',
      );
      assert.ok(exported.content.includes('Imported ' + suffix));
      assert.ok(exported.count >= 1);

      const onboarded = await ok(
        'ProductOnboardingView',
        'POST',
        '/api/v1/admin/products/onboarding',
        {
          title: 'Onboarded product ' + suffix,
          description: 'Product onboarding with initial stock',
          brandId: brand.id,
          subcategoryId: null,
          priceToman: '5432',
          initialStock: '7',
          weightG: '500',
          weightEvidenceSource: 'Integration fixture: measured gross parcel 500g',
          saleChannelMode: 'online_and_in_store',
        },
      );
      assert.equal(onboarded.inventory.skuId, onboarded.sku.id);
      assert.equal(onboarded.inventory.onHand, '7');
      assert.equal(onboarded.inventory.reserved, '0');
      assert.equal(onboarded.inventory.available, '7');
      const onboardedRoute = await ok(
        'RouteAdmin',
        'GET',
        '/api/v1/admin/routes?ownerType=product&ownerId=' + onboarded.product.id,
      );
      assert.equal(
        decodeURIComponent(onboardedRoute.path),
        '/product/onboarded-product-' + suffix + '/',
      );
      const onboardedInventory = await ok(
        'InventoryBalancePage',
        'GET',
        '/api/v1/admin/skus/' + onboarded.sku.id + '/inventory',
      );
      assert.equal(onboardedInventory.items.length, 1);
      assert.equal(onboardedInventory.items[0]?.onHand, '7');
      assert.equal(onboarded.product.active, true, 'Product Create defaults to Active');
      assert.equal(onboarded.product.shippingWeightMissing, false);
      const onboardedWithoutWeight = await ok(
        'ProductOnboardingView',
        'POST',
        '/api/v1/admin/products/onboarding',
        {
          title: 'Weightless onboarding fixture ' + randomUUID().slice(0, 12),
          priceToman: '5432',
          initialStock: '3',
          saleChannelMode: 'online_and_in_store',
          active: true,
        },
      );
      assert.equal(onboardedWithoutWeight.product.active, true);
      assert.equal(onboardedWithoutWeight.product.shippingWeightMissing, true);
      assert.equal(onboardedWithoutWeight.sku.weightG, null);
      assert.equal(onboardedWithoutWeight.inventory.onHand, '3');
      assert.equal(
        (await request('GET', '/api/v1/storefront/products/' + onboardedWithoutWeight.product.id))
          .statusCode,
        200,
        'An active weightless product must remain publicly discoverable',
      );
      for (const invalidWeight of [
        { weightG: '250' },
        { weightEvidenceSource: 'Measured weight on an invoice' },
        { weightG: '0', weightEvidenceSource: 'Measured on calibrated warehouse scale' },
      ]) {
        const bad = await request('POST', '/api/v1/admin/products/onboarding', {
          title: 'Invalid onboarded weight ' + suffix,
          priceToman: '5432',
          initialStock: '0',
          saleChannelMode: 'online_and_in_store',
          ...invalidWeight,
        });
        assert.equal(
          bad.statusCode,
          400,
          'Partial or invalid shipping-weight evidence is rejected',
        );
      }
      const inactiveOnboarded = await ok(
        'ProductAdmin',
        'PATCH',
        '/api/v1/admin/products/' + onboarded.product.id,
        { active: false },
        onboarded.product.version,
      );
      assert.equal(inactiveOnboarded.active, false);
      const onboardingFailureTitle = 'Onboarding rollback ' + suffix;
      assert.equal(
        (
          await request('POST', '/api/v1/admin/products/onboarding', {
            title: onboardingFailureTitle,
            priceToman: '1000',
            initialStock: '9223372036854775808',
            weightG: '500',
            weightEvidenceSource: 'Integration fixture: measured gross parcel 500g',
            saleChannelMode: 'online_and_in_store',
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await sql<{
            n: string;
          }>`select count(*)::text n from product where title=${onboardingFailureTitle}`.execute(db)
        ).rows[0]!.n,
        '0',
        'Invalid initial stock rolls back product, SKU and price creation',
      );

      const quickTagDefinition = await ok(
        'ProductPresentationDefinitionView',
        'POST',
        '/api/v1/admin/product-presentation-definitions',
        {
          kind: 'tag',
          code: 'integration-tag-' + suffix,
          name: 'Integration tag ' + suffix,
          iconKey: 'waves',
          valueMode: 'none',
        },
      );
      const quickFactDefinition = await ok(
        'ProductPresentationDefinitionView',
        'POST',
        '/api/v1/admin/product-presentation-definitions',
        {
          kind: 'fact',
          code: 'integration-volume-' + suffix,
          name: 'Integration volume ' + suffix,
          iconKey: 'ruler',
          valueMode: 'text',
        },
      );
      const quickMarketingDefinition = await ok(
        'ProductPresentationDefinitionView',
        'POST',
        '/api/v1/admin/product-presentation-definitions',
        {
          kind: 'marketing_label',
          code: 'integration-bestseller-' + suffix,
          name: 'Integration bestseller ' + suffix,
          iconKey: 'flame',
          valueMode: 'none',
        },
      );
      const presentationPage = await ok(
        'ProductPresentationDefinitionPage',
        'GET',
        '/api/v1/admin/product-presentation-definitions?status=active',
      );
      assert.ok(presentationPage.items.some((item) => item.id === quickTagDefinition.id));

      let product = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: uniqueSearchTerm + ' محصول آزمایشی',
        brandId: brand.id,
        categoryIds: [category.id],
        primaryCategoryId: category.id,
        shortDescription: 'Integration source of truth',
        saleChannelMode: 'online_and_in_store',
        quickView: {
          tags: [
            {
              definitionId: quickTagDefinition.id,
              label: 'ignored client label',
              iconKey: 'circle-check',
              value: null,
            },
          ],
          facts: [
            {
              definitionId: quickFactDefinition.id,
              label: 'ignored client label',
              iconKey: 'package',
              value: '250 ml',
            },
          ],
          benefits: ['Helps reduce hair loss', 'Suitable for daily use'],
          labels: [
            {
              definitionId: quickMarketingDefinition.id,
              label: 'ignored client label',
              iconKey: 'badge-check',
              value: null,
            },
          ],
        },
      });
      assert.deepEqual(product.quickView, {
        tags: [
          {
            definitionId: quickTagDefinition.id,
            label: 'Integration tag ' + suffix,
            iconKey: 'waves',
            value: null,
          },
        ],
        facts: [
          {
            definitionId: quickFactDefinition.id,
            label: 'Integration volume ' + suffix,
            iconKey: 'ruler',
            value: '250 ml',
          },
        ],
        benefits: ['Helps reduce hair loss', 'Suitable for daily use'],
        labels: [
          {
            definitionId: quickMarketingDefinition.id,
            label: 'Integration bestseller ' + suffix,
            iconKey: 'flame',
            value: null,
          },
        ],
      });
      const ppath = '/api/v1/admin/products/' + product.id;
      const route = await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
        namespaceId: namespace.id,
        ownerType: 'product',
        ownerId: product.id,
        ownerVersion: product.version,
        path: '/product/test-' + suffix + '/',
        reason: 'Test product route',
      });
      const seoControl = await ok('SeoControlPage', 'GET', '/api/v1/admin/seo/control');
      assert.ok(
        seoControl.items.some((item) => item.routeId === route.id && item.path === route.path),
      );
      assert.equal(typeof seoControl.pageInfo.hasNextPage, 'boolean');
      const searchedSeo = await ok(
        'SeoControlPage',
        'GET',
        '/api/v1/admin/seo/control?q=' +
          encodeURIComponent('test-' + suffix) +
          '&kind=product&limit=25',
      );
      assert.ok(searchedSeo.items.some((item) => item.routeId === route.id));
      assert.ok(searchedSeo.items.every((item) => item.kind === 'product'));
      const seoFirstPage = await ok('SeoControlPage', 'GET', '/api/v1/admin/seo/control?limit=1');
      assert.equal(seoFirstPage.items.length, 1);
      if (seoFirstPage.pageInfo.nextCursor) {
        const seoSecondPage = await ok(
          'SeoControlPage',
          'GET',
          '/api/v1/admin/seo/control?limit=1&cursor=' +
            encodeURIComponent(seoFirstPage.pageInfo.nextCursor),
        );
        assert.notEqual(seoSecondPage.items[0]?.routeId, seoFirstPage.items[0]?.routeId);
      }
      assert.equal(
        (await request('GET', '/api/v1/admin/seo/control?cursor=invalid')).statusCode,
        400,
      );
      const seoHealth = await ok(
        'SeoHealthPage',
        'GET',
        '/api/v1/admin/seo/health?q=' +
          encodeURIComponent('test-' + suffix) +
          '&kind=product&issue=missing_title&limit=25',
      );
      assert.ok(seoHealth.summary.totalRoutes >= 1);
      assert.ok(seoHealth.summary.routesWithIssues >= 1);
      assert.ok(seoHealth.summary.missingTitle >= 1);
      const healthItem = seoHealth.items.find((item) => item.routeId === route.id);
      assert.ok(healthItem);
      assert.ok(healthItem.issues.includes('missing_title'));
      assert.ok(healthItem.issues.includes('missing_description'));
      assert.equal(healthItem.ownerActive, true);
      assert.equal(typeof seoHealth.pageInfo.hasNextPage, 'boolean');
      assert.equal(
        (await request('GET', '/api/v1/admin/seo/health?issue=not-a-real-issue')).statusCode,
        400,
      );
      assert.equal(
        (await request('GET', '/api/v1/admin/seo/health?cursor=invalid')).statusCode,
        400,
      );
      assert.equal(product.active, true, 'New products are active by default');
      assert.equal(
        (await request('GET', ppath + '/publish-readiness')).statusCode,
        404,
        'Product publish-readiness is no longer part of the Admin contract',
      );
      const noCategory = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: 'Missing category ' + suffix,
        saleChannelMode: 'online_and_in_store',
      });
      const bulkFirst = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: 'Bulk first ' + suffix,
        active: false,
        saleChannelMode: 'online_and_in_store',
      });
      let bulkSecond = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
        title: 'Bulk second ' + suffix,
        active: false,
        saleChannelMode: 'online_and_in_store',
      });
      const bulkBrand = await ok('ProductBulkResult', 'POST', '/api/v1/admin/products/bulk', {
        items: [{ id: bulkFirst.id, version: bulkFirst.version }],
        action: 'set_brand',
        brandId: brand.id,
        reason: 'Bulk integration brand',
      });
      assert.equal(bulkBrand.count, 1);
      assert.equal(bulkBrand.items[0]?.brandId, brand.id);
      bulkSecond = await ok(
        'ProductAdmin',
        'PATCH',
        '/api/v1/admin/products/' + bulkSecond.id,
        { shortDescription: 'Advance version before stale bulk request' },
        bulkSecond.version,
      );
      const beforeAtomic = await ok(
        'ProductAdmin',
        'GET',
        '/api/v1/admin/products/' + bulkFirst.id,
      );
      assert.equal(
        (
          await request('POST', '/api/v1/admin/products/bulk', {
            items: [
              { id: bulkFirst.id, version: beforeAtomic.version },
              { id: bulkSecond.id, version: '1' },
            ],
            action: 'set_categories',
            categoryIds: [category.id],
            reason: 'Atomic stale version check',
          })
        ).statusCode,
        412,
      );
      const afterAtomic = await ok('ProductAdmin', 'GET', '/api/v1/admin/products/' + bulkFirst.id);
      assert.deepEqual(afterAtomic.categoryIds, beforeAtomic.categoryIds);
      assert.equal(afterAtomic.version, beforeAtomic.version);
      assert.equal(
        (
          await request('POST', '/api/v1/admin/routes', {
            namespaceId: namespace.id,
            ownerType: 'product',
            ownerId: noCategory.id,
            ownerVersion: noCategory.version,
            path: route.path,
            reason: 'Duplicate route must fail',
          })
        ).statusCode,
        409,
      );
      assert.equal(noCategory.active, true);
      assert.equal(
        (
          await request(
            'POST',
            ppath + '/publish',
            { policyVersion: 'product-publish-v1', reason: 'Legacy endpoint removed' },
            product.version,
          )
        ).statusCode,
        404,
      );
      assert.equal(
        (await request('GET', '/api/v1/storefront/products/' + product.id)).statusCode,
        200,
        'Active Product remains discoverable even before commercial data is complete',
      );
      let sku = await ok(
        'SkuAdmin',
        'POST',
        ppath + '/skus',
        { code: 'TEST-' + suffix, options: [] },
        product.version,
      );
      sku = await ok(
        'SkuAdmin',
        'POST',
        '/api/v1/admin/skus/' + sku.id + '/enable',
        { reason: 'Enable test SKU' },
        sku.version,
      );
      const weightlessProduct = await ok('ProductAdmin', 'GET', ppath);
      const deactivatedWithoutWeight = await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { active: false },
        weightlessProduct.version,
      );
      assert.equal(deactivatedWithoutWeight.active, false);
      assert.equal(deactivatedWithoutWeight.shippingWeightMissing, true);
      const activatedWithoutWeight = await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { active: true },
        deactivatedWithoutWeight.version,
      );
      assert.equal(activatedWithoutWeight.active, true, 'Activation must not require SKU weight');
      const editedWithoutWeight = await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { shortDescription: 'Metadata edit does not require a shipping weight' },
        activatedWithoutWeight.version,
      );
      assert.equal(
        editedWithoutWeight.shortDescription,
        'Metadata edit does not require a shipping weight',
      );
      const bulkDeactivatedWithoutWeight = await ok(
        'ProductBulkResult',
        'POST',
        '/api/v1/admin/products/bulk',
        {
          action: 'deactivate',
          items: [{ id: product.id, version: editedWithoutWeight.version }],
          reason: 'Testing activation without shipping weight',
        },
      );
      assert.equal(bulkDeactivatedWithoutWeight.items[0]?.active, false);
      const bulkActivatedWithoutWeight = await ok(
        'ProductBulkResult',
        'POST',
        '/api/v1/admin/products/bulk',
        {
          action: 'activate',
          items: [
            {
              id: product.id,
              version: bulkDeactivatedWithoutWeight.items[0].version,
            },
          ],
          reason: 'Activation must not require verified shipping weight',
        },
      );
      assert.equal(bulkActivatedWithoutWeight.items[0]?.active, true);
      assert.equal(bulkActivatedWithoutWeight.items[0]?.shippingWeightMissing, true);
      assert.equal(
        (await ok('SkuAdmin', 'GET', '/api/v1/admin/skus/' + sku.id)).weightG,
        null,
        'Activation must not silently invent a weight',
      );
      sku = await ok(
        'SkuAdmin',
        'PUT',
        '/api/v1/admin/skus/' + sku.id + '/shipping-weight',
        {
          weightG: '500',
          evidenceSource: 'Integration fixture verified gross package weight: 500g',
          reason: 'Integration product editing requires verified weight',
        },
        sku.version,
      );
      assert.equal(Number(sku.weightG), 500, 'Admin SKU weight edit must persist verified weight');
      assert.equal((await ok('ProductAdmin', 'GET', ppath)).shippingWeightMissing, false);
      await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { active: true },
        (await ok('ProductAdmin', 'GET', ppath)).version,
      );
      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/admin/products/' + noCategory.id + '/skus',
            { code: sku.code, options: [] },
            noCategory.version,
          )
        ).statusCode,
        409,
        'Global SKU code uniqueness',
      );
      assert.equal(
        (
          await request(
            'POST',
            ppath + '/skus',
            { code: 'DUP-' + suffix, options: [] },
            (await ok('ProductAdmin', 'GET', ppath)).version,
          )
        ).statusCode,
        409,
        'Duplicate empty option signature',
      );
      const policy = await ok('PricingPolicyView', 'GET', '/api/v1/admin/pricing-policy');
      const priceInput = {
        moneyUnitId: policy.moneyUnitId,
        financePolicyVersion: 'consumer-price-v1',
        periods: [
          {
            validFrom: new Date(Date.now() - 1000).toISOString(),
            selling: { amount: '1234.5', unit: 'toman' },
          },
        ],
        reason: 'Set test base price',
      };
      const price = await ok(
        'PriceCurrent',
        'POST',
        '/api/v1/admin/skus/' + sku.id + '/price-timelines',
        priceInput,
      );
      assert.equal(price.selling?.minor, '12350');
      assert.equal(price.consumerPayable, null);
      assert.equal(
        (
          await ok(
            'PriceRevisionPage',
            'GET',
            '/api/v1/admin/price-timelines/' + price.timelineId + '/revisions',
          )
        ).items.length,
        1,
      );
      const location = (await ok('StockLocationViewPage', 'GET', '/api/v1/admin/stock-locations'))
        .items[0]!;
      const account = await ok('InventoryBalance', 'POST', '/api/v1/admin/inventory-accounts', {
        skuId: sku.id,
        stockLocationId: location.id,
        initialOnHand: '0',
        reason: 'Zero stock opening',
      });
      const bytes = await sharp({
        create: { width: 40, height: 30, channels: 3, background: '#c8d4db' },
      })
        .png()
        .toBuffer();
      const upload = await ok('UploadAuthorization', 'POST', '/api/v1/admin/media/upload-intents', {
        filename: 'test.png',
        contentType: 'image/png',
        sizeBytes: bytes.length,
      });
      const uploaded = await request('PUT', upload.uploadUrl, bytes, undefined, {
        'content-type': 'image/png',
      });
      assert.equal(uploaded.statusCode, 200, 'S3 source upload');
      assert.equal(
        (
          await request('POST', '/api/v1/admin/media/upload-intents', {
            filename: 'oversize.png',
            contentType: 'image/png',
            sizeBytes: 10485761,
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (await request('PUT', upload.uploadUrl, bytes, undefined, { 'content-type': 'image/jpeg' }))
          .statusCode,
        400,
        'MIME mismatch is rejected',
      );
      const mediaStarted = performance.now();
      await ok('Pending', 'POST', '/api/v1/admin/media/' + upload.assetId + '/finalize', {
        uploadIntentId: upload.uploadIntentId,
        ...uploaded.json<Schemas['UploadReceipt']>(),
      });
      const deadline = Date.now() + 30000;
      let asset: Schemas['MediaAdmin'];
      do {
        asset = await ok('MediaAdmin', 'GET', '/api/v1/admin/media/' + upload.assetId);
        if (asset.state === 'ready') break;
        await delay(250);
      } while (Date.now() < deadline);
      assert.equal(asset.state, 'ready', 'Worker installs sanitized derivatives');
      t.diagnostic(
        'Upload finalize to ready derivatives: ' +
          (performance.now() - mediaStarted).toFixed(1) +
          ' ms.',
      );
      const derivative = asset.manifest!.derivatives[0]!;
      assert.equal(derivative.width, derivative.height, 'Product derivatives use a square canvas');
      const deliveredDerivative = await request('GET', new URL(derivative.url).pathname);
      assert.equal(deliveredDerivative.statusCode, 200);
      assert.equal(
        deliveredDerivative.headers['cache-control'],
        'public,max-age=31536000,immutable',
        'Versioned derivative delivery is CDN/browser-cacheable without revalidation',
      );
      await t.test(
        'media processing isolates the current profile attempt from historical profiles',
        async () => {
          const profileUpload = await ok(
            'UploadAuthorization',
            'POST',
            '/api/v1/admin/media/upload-intents',
            {
              filename: 'profile-isolation.png',
              contentType: 'image/png',
              sizeBytes: bytes.length,
            },
          );
          const profileUploaded = await request('PUT', profileUpload.uploadUrl, bytes, undefined, {
            'content-type': 'image/png',
          });
          assert.equal(profileUploaded.statusCode, 200);
          await ok(
            'Pending',
            'POST',
            '/api/v1/admin/media/' + profileUpload.assetId + '/finalize',
            {
              uploadIntentId: profileUpload.uploadIntentId,
              ...profileUploaded.json<Schemas['UploadReceipt']>(),
            },
          );
          const profileDeadline = Date.now() + 30000;
          let profileAsset: Schemas['MediaAdmin'];
          do {
            profileAsset = await ok(
              'MediaAdmin',
              'GET',
              '/api/v1/admin/media/' + profileUpload.assetId,
            );
            if (profileAsset.state === 'ready') break;
            await delay(250);
          } while (Date.now() < profileDeadline);
          assert.equal(profileAsset.state, 'ready');
          assert.equal(
            profileAsset.manifest?.derivatives.some(
              (derivative) => derivative.profile === 'webp-480',
            ),
            true,
          );

          const sourceVersion = (
            await sql<{
              source_version: string;
            }>`select source_version from media_asset where id=${profileUpload.assetId}`.execute(db)
          ).rows[0]!.source_version;
          await sql`update media_processing_attempt set profile_version='product-image-v1'
          where asset_id=${profileUpload.assetId} and profile_version='product-image-v4'`.execute(
            db,
          );
          await sql`insert into media_processing_attempt(id,asset_id,source_version,profile_version,state,attempts)
          values(${randomUUID()},${profileUpload.assetId},${sourceVersion},'product-image-v4','pending',0)`.execute(
            db,
          );
          await sql`update media_asset set state='quarantined' where id=${profileUpload.assetId}`.execute(
            db,
          );

          const leaseToken = randomUUID();
          const processed = await media.processImage(
            profileUpload.assetId,
            sourceVersion,
            leaseToken,
          );
          const leasedStates = (
            await sql<{ profile_version: string; state: string }>`select profile_version,state
            from media_processing_attempt where asset_id=${profileUpload.assetId} order by profile_version`.execute(
              db,
            )
          ).rows;
          assert.deepEqual(leasedStates, [
            { profile_version: 'product-image-v1', state: 'succeeded' },
            { profile_version: 'product-image-v4', state: 'leased' },
          ]);

          await writeTransaction(db, (tx) =>
            media.install(
              tx,
              serviceActor('test.media-profile-isolation'),
              profileUpload.assetId,
              sourceVersion,
              leaseToken,
              { ...processed, outputs: [] },
            ),
          );
          const installedStates = (
            await sql<{ profile_version: string; state: string }>`select profile_version,state
            from media_processing_attempt where asset_id=${profileUpload.assetId} order by profile_version`.execute(
              db,
            )
          ).rows;
          assert.deepEqual(installedStates, [
            { profile_version: 'product-image-v1', state: 'succeeded' },
            { profile_version: 'product-image-v4', state: 'succeeded' },
          ]);
        },
      );
      product = await ok('ProductAdmin', 'GET', ppath);
      const usage = await ok(
        'MediaUsage',
        'POST',
        ppath + '/media',
        { assetId: upload.assetId, alt: 'تصویر محصول', presentationPreset: 'tall' },
        product.version,
      );
      assert.equal(usage.presentationPreset, 'tall');
      product = await ok('ProductAdmin', 'GET', ppath);
      await ok('Command', 'POST', ppath + '/media/' + usage.id + '/primary', {}, product.version);
      const meta = await ok(
        'MetadataAdmin',
        'GET',
        '/api/v1/admin/routes/' + route.id + '/metadata',
      );
      await ok(
        'MetadataAdmin',
        'PUT',
        '/api/v1/admin/routes/' + route.id + '/metadata',
        {
          title: 'عنوان مستقل ' + suffix,
          description: 'توضیحات محصول',
          indexable: true,
          canonicalMode: 'self',
          reason: 'Test metadata',
        },
        meta.metadataVersion,
      );
      product = await ok('ProductAdmin', 'GET', ppath);
      product = await ok('ProductAdmin', 'PATCH', ppath, { active: false }, product.version);
      assert.equal(product.active, false);
      assert.equal(
        (await request('GET', '/api/v1/storefront/products/' + product.id)).statusCode,
        404,
        'Inactive Product is hidden from Storefront',
      );
      product = await ok('ProductAdmin', 'PATCH', ppath, { active: true }, product.version);
      assert.equal(product.active, true);
      const page = await ok('ProductPage', 'GET', '/api/v1/storefront/products/' + product.id);
      assert.deepEqual(page.product.quickView, product.quickView);
      assert.equal(page.skus[0]!.offer.availability, 'unavailable');
      assert.equal(page.skus[0]!.offer.selling?.minor, '12350');
      assert.equal(page.recommendations?.strategyVersion, 'related-v1');
      assert.ok(
        ['category', 'brand', 'category_and_brand', 'none'].includes(
          page.recommendations?.basis ?? 'none',
        ),
      );
      assert.equal(
        page.recommendations?.items.some((item) => item.id === product.id) ?? false,
        false,
        'recommendations must never contain the current Product',
      );
      assert.equal(page.seo.title, 'عنوان مستقل ' + suffix);
      assert.doesNotMatch(JSON.stringify(page.structuredData), /"Offer"/);
      const normalizedSearchQuery = uniqueSearchTerm + ' آزمايشی';
      const search = await ok(
        'SearchPage',
        'GET',
        '/api/v1/storefront/search/products?q=' + encodeURIComponent(normalizedSearchQuery),
      );
      assert.equal(search.queryState, 'results');
      assert.equal(search.normalizedQuery, uniqueSearchTerm + ' آزمایشی');
      assert.ok(search.items.some((item) => item.id === product.id));
      assert.equal(
        search.items.find((item) => item.id === product.id)!.offer?.selling?.minor,
        '12350',
      );
      const prefixSearch = await ok(
        'SearchPage',
        'GET',
        '/api/v1/storefront/search/products?q=' + encodeURIComponent(uniqueSearchTerm.slice(0, -2)),
      );
      assert.ok(prefixSearch.items.some((item) => item.id === product.id));
      const prefixPlan = await db.transaction().execute(async (tx) => {
        await sql`set local enable_seqscan=off`.execute(tx);
        return (
          await sql<{ 'QUERY PLAN': unknown }>`explain (format json)
            select resource_id from search_document
            where title_normalized like ${'محصول آز%'} escape '!'`.execute(tx)
        ).rows;
      });
      assert.match(JSON.stringify(prefixPlan), /search_title/);
      const emptySearch = await ok('SearchPage', 'GET', '/api/v1/storefront/search/products');
      assert.deepEqual(
        {
          state: emptySearch.queryState,
          total: emptySearch.pageInfo.total,
          items: emptySearch.items.length,
        },
        { state: 'empty', total: 0, items: 0 },
      );
      const missingSearch = await ok(
        'SearchPage',
        'GET',
        '/api/v1/storefront/search/products?q=دارومارکتناموجودzzq987',
      );
      assert.equal(missingSearch.queryState, 'no_results');
      assert.equal(missingSearch.pageInfo.total, 0);
      assert.equal(
        (await request('GET', '/api/v1/storefront/search/products?q=دارومارکتناموجودzzq987&page=2'))
          .statusCode,
        404,
      );
      assert.equal(
        (await request('GET', '/api/v1/storefront/search/products?q=' + 'x'.repeat(201)))
          .statusCode,
        400,
      );
      const timings: number[] = [];
      let maxQueries = 0;
      for (let sample = 0; sample < 20; sample++) {
        queryCount = 0;
        const started = performance.now();
        await ok('ProductPage', 'GET', '/api/v1/storefront/products/' + product.id);
        timings.push(performance.now() - started);
        maxQueries = Math.max(maxQueries, queryCount);
      }
      timings.sort((a, b) => a - b);
      // The current PDP contract includes recommendations, reviews, SEO, Brand routing,
      // availability, promotion evaluation and Quick PDP presentation in one request.
      // Keep this exact ceiling so future work cannot silently add another SQL round trip.
      assert.ok(maxQueries <= 26, 'PDP query budget: observed ' + maxQueries);
      assert.ok(timings[18]! < 1000, 'Local P95 smoke budget');
      t.diagnostic(
        'PDP 20 current reads: P95 ' +
          timings[18]!.toFixed(1) +
          ' ms; max ' +
          maxQueries +
          ' SQL statements including transaction and rate limit.',
      );
      assert.ok(
        (
          await ok('CategoryPage', 'GET', '/api/v1/storefront/categories/' + category.id + '/page')
        ).items.some((p) => p.id === product.id),
      );
      await t.test('PLP bounded hydration and concurrent price histories', async () => {
        const concurrentPrices = await Promise.all([
          request(
            'PUT',
            '/api/v1/admin/price-timelines/' + price.timelineId,
            priceInput,
            price.version!,
          ),
          request(
            'PUT',
            '/api/v1/admin/price-timelines/' + price.timelineId,
            priceInput,
            price.version!,
          ),
        ]);
        assert.deepEqual(concurrentPrices.map((r) => r.statusCode).sort(), [200, 412]);
        const first = await ok(
          'PriceRevisionPage',
          'GET',
          '/api/v1/admin/price-timelines/' + price.timelineId + '/revisions?limit=1',
        );
        assert.ok(first.pageInfo.nextCursor);
        const second = await ok(
          'PriceRevisionPage',
          'GET',
          '/api/v1/admin/price-timelines/' +
            price.timelineId +
            '/revisions?limit=1&cursor=' +
            encodeURIComponent(first.pageInfo.nextCursor),
        );
        assert.notEqual(first.items[0]!.id, second.items[0]!.id);
        const beforeSchedule = await ok(
          'PriceCurrent',
          'GET',
          '/api/v1/admin/skus/' + sku.id + '/price',
        );
        const startsAt = new Date(Date.now() + 2_000).toISOString();
        const scheduled = await ok(
          'PriceCurrent',
          'POST',
          '/api/v1/admin/price-timelines/' + beforeSchedule.timelineId + '/schedule',
          {
            skuId: sku.id,
            startsAt,
            sellingToman: '1300',
            comparisonToman: null,
            reason: 'Scheduled integration price',
          },
          beforeSchedule.version!,
        );
        assert.equal(scheduled.selling?.minor, beforeSchedule.selling?.minor);
        const pricingControl = await ok(
          'PricingControlPage',
          'GET',
          '/api/v1/admin/pricing/control',
        );
        assert.ok(
          pricingControl.items.some(
            (item) =>
              item.timelineId === beforeSchedule.timelineId &&
              item.scheduledAt === startsAt &&
              item.scheduledSellingRial === '13000',
          ),
        );
        const pricingFirstPage = await ok(
          'PricingControlPage',
          'GET',
          '/api/v1/admin/pricing/control?limit=1',
        );
        assert.equal(pricingFirstPage.items.length, 1);
        assert.ok(pricingFirstPage.pageInfo.nextCursor);
        const pricingSecondPage = await ok(
          'PricingControlPage',
          'GET',
          '/api/v1/admin/pricing/control?limit=1&cursor=' +
            encodeURIComponent(pricingFirstPage.pageInfo.nextCursor),
        );
        assert.notEqual(
          pricingSecondPage.items[0]?.timelineId,
          pricingFirstPage.items[0]?.timelineId,
        );
        const scheduledOnlyControl = await ok(
          'PricingControlPage',
          'GET',
          '/api/v1/admin/pricing/control?scheduledOnly=true&limit=25',
        );
        assert.ok(scheduledOnlyControl.items.length >= 1);
        assert.ok(scheduledOnlyControl.items.every((item) => item.scheduledAt !== null));
        const searchedPricing = await ok(
          'PricingControlPage',
          'GET',
          '/api/v1/admin/pricing/control?q=' + encodeURIComponent(sku.code) + '&limit=25',
        );
        assert.ok(searchedPricing.items.some((item) => item.skuId === sku.id));
        assert.equal(
          (await request('GET', '/api/v1/admin/pricing/control?cursor=invalid')).statusCode,
          400,
        );
        const scheduleDeadline = Date.now() + 10_000;
        let afterSchedule = await ok(
          'PriceCurrent',
          'GET',
          '/api/v1/admin/skus/' + sku.id + '/price',
        );
        while (afterSchedule.selling?.minor !== '13000' && Date.now() < scheduleDeadline) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          afterSchedule = await ok(
            'PriceCurrent',
            'GET',
            '/api/v1/admin/skus/' + sku.id + '/price',
          );
        }
        assert.equal(afterSchedule.selling?.minor, '13000');
        const scheduledHistory = await ok(
          'PriceRevisionPage',
          'GET',
          '/api/v1/admin/price-timelines/' + beforeSchedule.timelineId + '/revisions?limit=1',
        );
        assert.equal(scheduledHistory.items[0]?.periods.length, 2);
        const plpUrl = '/api/v1/storefront/categories/' + category.id + '/page';
        queryCount = 0;
        await ok('CategoryPage', 'GET', plpUrl);
        const single = queryCount;
        // Controlled test-only fixtures use the same validated HTTP commands as the first product.
        let highestPricedProductId = '';
        for (let n = 0; n < 23; n++) {
          let p = await ok('ProductAdmin', 'POST', '/api/v1/admin/products', {
            title: 'PLP fixture ' + suffix + ' ' + n,
            brandId: brand.id,
            categoryIds: [category.id],
            primaryCategoryId: category.id,
            saleChannelMode: 'online_and_in_store',
          });
          const path = '/api/v1/admin/products/' + p.id;
          const s = await ok(
            'SkuAdmin',
            'POST',
            path + '/skus',
            { code: 'PLP-' + suffix + '-' + n, options: [] },
            p.version,
          );
          await ok(
            'SkuAdmin',
            'POST',
            '/api/v1/admin/skus/' + s.id + '/enable',
            { reason: 'Test fixture' },
            s.version,
          );
          const fixturePriceInput = {
            ...priceInput,
            periods: [
              {
                ...priceInput.periods[0],
                selling: { amount: String(2000 + n), unit: 'toman' as const },
              },
            ],
            reason: 'Set PLP fixture base price',
          };
          await ok(
            'PriceCurrent',
            'POST',
            '/api/v1/admin/skus/' + s.id + '/price-timelines',
            fixturePriceInput,
          );
          if (n === 22) highestPricedProductId = p.id;
          p = await ok('ProductAdmin', 'GET', path);
          await ok('RouteAdmin', 'POST', '/api/v1/admin/routes', {
            namespaceId: namespace.id,
            ownerType: 'product',
            ownerId: p.id,
            ownerVersion: p.version,
            path: '/product/plp-' + suffix + '-' + n + '/',
            reason: 'Test fixture',
          });
          const attached = await request(
            'POST',
            path + '/media',
            { assetId: upload.assetId, alt: 'Controlled PLP fixture' },
            p.version,
          );
          assert.equal(attached.statusCode, 201);
          const usage = attached.json<Schemas['MediaUsage']>();
          await ok(
            'Command',
            'POST',
            path + '/media/' + usage.id + '/primary',
            {},
            String(attached.headers['x-owner-version']),
          );
          p = await ok('ProductAdmin', 'GET', path);
          assert.equal(p.active, true);
        }
        assert.ok(highestPricedProductId);
        const categoryPriceAsc = await ok('CategoryPage', 'GET', plpUrl + '?sort=priceAsc');
        assert.equal(categoryPriceAsc.items[0]!.id, product.id);
        assert.equal(categoryPriceAsc.seo.indexable, false);
        assert.match(categoryPriceAsc.seo.canonicalPath, /\?sort=priceAsc$/);
        const categoryPriceDesc = await ok('CategoryPage', 'GET', plpUrl + '?sort=priceDesc');
        assert.equal(categoryPriceDesc.items[0]!.id, highestPricedProductId);
        const categoryNewest = await ok('CategoryPage', 'GET', plpUrl + '?sort=newest');
        assert.equal(categoryNewest.pageInfo.total, 24);
        assert.equal(categoryNewest.items.length, 24);
        const categoryBestSelling = await ok('CategoryPage', 'GET', plpUrl + '?sort=bestSelling');
        assert.equal(categoryBestSelling.pageInfo.total, 24);
        assert.equal(categoryBestSelling.items.length, 24);
        const categoryFacet = categoryPriceDesc.brandFacet.values.find(
          (value) => value.brandId === brand.id,
        );
        assert.deepEqual(categoryFacet, {
          brandId: brand.id,
          name: brand.name,
          count: 24,
        });
        const categoryByBrand = await ok('CategoryPage', 'GET', plpUrl + '?brandId=' + brand.id);
        assert.equal(categoryByBrand.pageInfo.total, 24);
        assert.equal(categoryByBrand.seo.indexable, false);
        assert.match(categoryByBrand.seo.canonicalPath, /\?brandId=/);
        const categoryEmptyBrand = await ok(
          'CategoryPage',
          'GET',
          plpUrl + '?brandId=' + emptyBrand.id,
        );
        assert.equal(categoryEmptyBrand.pageInfo.total, 0);
        assert.equal(categoryEmptyBrand.items.length, 0);
        assert.deepEqual(
          categoryEmptyBrand.brandFacet.values.find((value) => value.brandId === emptyBrand.id),
          { brandId: emptyBrand.id, name: emptyBrand.name, count: 0 },
        );
        assert.deepEqual(
          categoryEmptyBrand.brandFacet.values.find((value) => value.brandId === brand.id),
          { brandId: brand.id, name: brand.name, count: 24 },
        );
        const brandUrl = '/api/v1/storefront/brands/' + brand.id + '/page';
        queryCount = 0;
        const brandPage = await ok('BrandPage', 'GET', brandUrl);
        const brandQueries = queryCount;
        assert.ok(brandQueries <= single + 1, 'Brand PLP SQL count must remain bounded');
        assert.equal(brandPage.brand.id, brand.id);
        assert.equal(brandPage.brand.name, brand.name);
        assert.equal(brandPage.items.length, 24);
        assert.equal(brandPage.pageInfo.total, 24);
        assert.equal(brandPage.seo.canonicalPath, brandRoute.path);
        const brandPriceAsc = await ok('BrandPage', 'GET', brandUrl + '?sort=priceAsc');
        assert.equal(brandPriceAsc.items[0]!.id, product.id);
        assert.equal(brandPriceAsc.seo.indexable, false);
        assert.match(brandPriceAsc.seo.canonicalPath, /\?sort=priceAsc$/);
        const brandPriceDesc = await ok('BrandPage', 'GET', brandUrl + '?sort=priceDesc');
        assert.equal(brandPriceDesc.items[0]!.id, highestPricedProductId);
        const brandNewest = await ok('BrandPage', 'GET', brandUrl + '?sort=newest');
        assert.equal(brandNewest.pageInfo.total, 24);
        const brandBestSelling = await ok('BrandPage', 'GET', brandUrl + '?sort=bestSelling');
        assert.equal(brandBestSelling.pageInfo.total, 24);

        const navigation = await ok('NavigationView', 'GET', '/api/v1/storefront/navigation');
        const navigationBrand = navigation.brands.find((item) => item.id === brand.id);
        assert.deepEqual(navigationBrand, {
          id: brand.id,
          name: brand.name,
          path: brandRoute.path,
        });

        const publicDirectory = await ok(
          'CategoryDirectoryView',
          'GET',
          '/api/v1/storefront/catalog/categories',
        );
        assert.ok(publicDirectory.items.some((item) => item.id === category.id));
        assert.ok(publicDirectory.items.every((item) => item.path.startsWith('/')));
        assert.equal(
          new Set(publicDirectory.items.map((item) => item.id)).size,
          publicDirectory.items.length,
        );

        const home = await ok('HomePageView', 'GET', '/api/v1/storefront/home');
        assert.deepEqual(home.sections, []);

        const sitemapSummary = await ok(
          'SitemapSummary',
          'GET',
          '/api/v1/storefront/seo/sitemap/summary',
        );
        assert.ok(sitemapSummary.counts.product >= 24);
        assert.ok(sitemapSummary.counts.category >= 1);
        assert.ok(sitemapSummary.counts.brand >= 1);
        const productSitemap = await ok(
          'SitemapRoutePage',
          'GET',
          '/api/v1/storefront/seo/sitemap/routes?kind=product&page=1&pageSize=10000',
        );
        assert.equal(productSitemap.pageInfo.total, sitemapSummary.counts.product);
        assert.ok(productSitemap.items.some((item) => item.path === route.path));
        assert.equal(
          productSitemap.items.filter(
            (item) =>
              item.path === route.path || item.path.startsWith('/product/plp-' + suffix + '-'),
          ).length,
          24,
        );
        const categorySitemap = await ok(
          'SitemapRoutePage',
          'GET',
          '/api/v1/storefront/seo/sitemap/routes?kind=category&page=1&pageSize=10000',
        );
        assert.ok(
          categorySitemap.items.some(
            (item) => item.path === '/product-category/test-' + suffix + '/',
          ),
        );
        const brandSitemap = await ok(
          'SitemapRoutePage',
          'GET',
          '/api/v1/storefront/seo/sitemap/routes?kind=brand&page=1&pageSize=10000',
        );
        assert.ok(brandSitemap.items.some((item) => item.path === brandRoute.path));
        assert.equal(
          (
            await request(
              'GET',
              '/api/v1/storefront/seo/sitemap/routes?kind=search&page=1&pageSize=10000',
            )
          ).statusCode,
          400,
        );
        assert.equal(
          (
            await request(
              'GET',
              '/api/v1/storefront/seo/sitemap/routes?kind=brand&page=2&pageSize=10000',
            )
          ).statusCode,
          404,
        );

        const brandMeta = await ok(
          'MetadataAdmin',
          'GET',
          '/api/v1/admin/routes/' + brandRoute.id + '/metadata',
        );
        await ok(
          'MetadataAdmin',
          'PUT',
          '/api/v1/admin/routes/' + brandRoute.id + '/metadata',
          {
            title: brandMeta.title,
            description: brandMeta.description,
            indexable: false,
            canonicalMode: 'self',
            reason: 'Verify sitemap excludes noindex Brand',
          },
          brandMeta.metadataVersion,
        );
        const sitemapAfterNoindex = await ok(
          'SitemapSummary',
          'GET',
          '/api/v1/storefront/seo/sitemap/summary',
        );
        assert.equal(sitemapAfterNoindex.counts.brand, sitemapSummary.counts.brand - 1);
        const brandSitemapAfterNoindexResponse = await request(
          'GET',
          '/api/v1/storefront/seo/sitemap/routes?kind=brand&page=1&pageSize=10000',
        );
        if (sitemapAfterNoindex.counts.brand === 0) {
          assert.equal(brandSitemapAfterNoindexResponse.statusCode, 404);
        } else {
          assert.equal(brandSitemapAfterNoindexResponse.statusCode, 200);
          const brandSitemapAfterNoindex =
            brandSitemapAfterNoindexResponse.json<Schemas['SitemapRoutePage']>();
          assert.equal(brandSitemapAfterNoindex.pageInfo.total, sitemapAfterNoindex.counts.brand);
          assert.ok(!brandSitemapAfterNoindex.items.some((item) => item.path === brandRoute.path));
        }
        assert.equal((await ok('BrandPage', 'GET', brandUrl)).seo.indexable, false);

        const searchSortUrl = '/api/v1/storefront/search/products?q=' + encodeURIComponent(suffix);
        const searchPriceAsc = await ok('SearchPage', 'GET', searchSortUrl + '&sort=priceAsc');
        assert.equal(searchPriceAsc.items.length, 24);
        assert.equal(searchPriceAsc.items[0]!.id, product.id);
        const searchPriceDesc = await ok('SearchPage', 'GET', searchSortUrl + '&sort=priceDesc');
        assert.equal(searchPriceDesc.items[0]!.id, highestPricedProductId);
        assert.deepEqual(
          searchPriceDesc.brandFacet.values.find((value) => value.brandId === brand.id),
          { brandId: brand.id, name: brand.name, count: 24 },
        );
        const searchByBrand = await ok('SearchPage', 'GET', searchSortUrl + '&brandId=' + brand.id);
        assert.equal(searchByBrand.pageInfo.total, 24);
        const searchByCategory = await ok(
          'SearchPage',
          'GET',
          searchSortUrl + '&categoryId=' + category.id,
        );
        assert.equal(searchByCategory.pageInfo.total, 24);
        assert.deepEqual(
          searchByCategory.categoryFacet.values.find((value) => value.categoryId === category.id),
          { categoryId: category.id, name: category.name, count: 24 },
        );
        const searchPriceRange = await ok(
          'SearchPage',
          'GET',
          searchSortUrl + '&maxPriceIrr=15000',
        );
        assert.equal(searchPriceRange.pageInfo.total, 1);
        assert.equal(searchPriceRange.items[0]!.id, product.id);
        const searchInStock = await ok(
          'SearchPage',
          'GET',
          searchSortUrl + '&availability=inStock',
        );
        assert.equal(searchInStock.pageInfo.total, 0);
        const searchNewest = await ok('SearchPage', 'GET', searchSortUrl + '&sort=newest');
        assert.equal(searchNewest.pageInfo.total, 24);
        assert.equal(searchNewest.items.length, 24);
        assert.ok(searchNewest.items.some((item) => item.id === product.id));
        assert.ok(searchNewest.items.some((item) => item.id === highestPricedProductId));
        const privateSearchEventId = randomUUID();
        const searchBestSelling = await ok(
          'SearchPage',
          'GET',
          searchSortUrl + '&sort=bestSelling',
        );
        assert.equal(searchBestSelling.pageInfo.total, 24);
        assert.equal(searchBestSelling.items.length, 24);
        const searchEvent = await request(
          'POST',
          '/api/v1/storefront/search/events',
          {
            eventId: privateSearchEventId,
            normalizedQuery: suffix,
            queryState: 'results',
            resultCount: 24,
            filters: { categoryId: category.id, availability: false },
          },
          undefined,
          { origin: security.publicOrigin },
        );
        assert.equal(searchEvent.statusCode, 202);
        const storedSearch = (
          await sql<{ normalized_query: string; filters: unknown }>`
          select normalized_query,filters from search_query_event where id=${privateSearchEventId}`.execute(
            db,
          )
        ).rows[0]!;
        assert.equal(storedSearch.normalized_query, '[redacted]');
        assert.deepEqual(storedSearch.filters, {});
        assert.equal(searchEvent.json<Schemas['SearchEventAccepted']>().accepted, true);
        assert.equal(
          (await request('GET', searchSortUrl + '&minPriceIrr=20000&maxPriceIrr=10000')).statusCode,
          400,
        );
        const searchEmptyBrand = await ok(
          'SearchPage',
          'GET',
          searchSortUrl + '&brandId=' + emptyBrand.id,
        );
        assert.equal(searchEmptyBrand.queryState, 'no_results');
        assert.equal(searchEmptyBrand.pageInfo.total, 0);
        assert.deepEqual(
          searchEmptyBrand.brandFacet.values.find((value) => value.brandId === emptyBrand.id),
          { brandId: emptyBrand.id, name: emptyBrand.name, count: 0 },
        );
        assert.deepEqual(
          searchEmptyBrand.brandFacet.values.find((value) => value.brandId === brand.id),
          { brandId: brand.id, name: brand.name, count: 24 },
        );
        assert.equal((await request('GET', plpUrl + '?sort=invalid')).statusCode, 400);
        assert.equal((await request('GET', brandUrl + '?sort=invalid')).statusCode, 400);
        assert.equal((await request('GET', searchSortUrl + '&sort=invalid')).statusCode, 400);
        const timings: number[] = [];
        let maximum = 0;
        for (let n = 0; n < 20; n++) {
          queryCount = 0;
          const start = performance.now();
          const page = await ok('CategoryPage', 'GET', plpUrl);
          assert.equal(page.items.length, 24);
          timings.push(performance.now() - start);
          maximum = Math.max(maximum, queryCount);
        }
        timings.sort((a, b) => a - b);
        assert.ok(maximum <= single + 1, 'PLP SQL count must not grow per card');
        assert.ok(timings[18]! < 1000);
        t.diagnostic(
          'PLP 1 vs 24 products: ' +
            single +
            ' vs ' +
            maximum +
            ' SQL statements; 20 reads P95 ' +
            timings[18]!.toFixed(1) +
            ' ms.',
        );
      });
      const concurrent = await Promise.all([
        request(
          'POST',
          '/api/v1/admin/inventory-accounts/' + account.id + '/adjustments',
          { onHandDelta: '2', reasonCode: 'correction', reason: 'Concurrent count' },
          account.version,
        ),
        request(
          'POST',
          '/api/v1/admin/inventory-accounts/' + account.id + '/adjustments',
          { onHandDelta: '3', reasonCode: 'correction', reason: 'Concurrent count' },
          account.version,
        ),
      ]);
      assert.deepEqual(concurrent.map((r) => r.statusCode).sort(), [200, 412]);
      const purchasablePage = await ok(
        'ProductPage',
        'GET',
        '/api/v1/storefront/products/' + product.id,
      );
      assert.equal(purchasablePage.skus[0]!.offer.availability, 'available');
      assert.equal(
        purchasablePage.skus[0]!.offer.cartEligible,
        true,
        'Active + enabled SKU + price + inventory must be cart eligible',
      );
      const campaignId = randomUUID();
      await sql`insert into promotion_campaign(id,campaign_type,name,status,effect_type,
        percentage_bps,starts_at,ends_at,created_by,updated_by)
        values(${campaignId},'darotime','Checkout consistency','active','percentage',2000,
        now()-interval '1 hour',now()+interval '1 hour',${principal},${principal})`.execute(db);
      await sql`insert into promotion_campaign_sku(promotion_id,sku_id,assigned_by)
        values(${campaignId},${sku.id},${principal})`.execute(db);
      const promotedPage = await ok(
        'ProductPage',
        'GET',
        '/api/v1/storefront/products/' + product.id,
      );
      const expectedPromotion = promotedPage.skus[0]!.offer.promotion!;
      assert.ok(expectedPromotion);
      const ensuredCartResponse = await request(
        'POST',
        '/api/v1/storefront/cart',
        undefined,
        undefined,
        { origin: security.publicOrigin },
      );
      assert.equal(
        ensuredCartResponse.statusCode,
        200,
        'Cart ensure failed: ' + ensuredCartResponse.body,
      );
      const ensuredCart = ensuredCartResponse.json<Schemas['CartView']>();
      assert.equal(ensuredCart.items.length, 0);
      const legacySaleEligibility = (
        await sql<{
          status: string;
        }>`select sale_eligibility_status status from product where id=${product.id}`.execute(db)
      ).rows[0]?.status;
      assert.equal(
        legacySaleEligibility,
        'pending_review',
        'Legacy sale eligibility must not gate storefront purchasing',
      );
      const addedCartResponse = await request(
        'POST',
        '/api/v1/storefront/cart/items',
        { skuId: sku.id, quantity: 1 },
        ensuredCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(addedCartResponse.statusCode, 200);
      let addedCart = addedCartResponse.json<Schemas['CartView']>();
      assert.equal(addedCart.items[0]?.skuId, sku.id);
      assert.ok(addedCart.items[0].media?.derivatives.length, 'Cart exposes ready product image');
      assert.equal(
        addedCart.items[0]?.media?.assetId,
        upload.assetId,
        'Storefront cart response must expose the product primary media',
      );
      assert.equal(addedCart.issues.length, 0);
      assert.equal(addedCart.items[0].unitSellingIrr, expectedPromotion.effectiveSelling.minor);
      assert.equal(addedCart.subtotalIrr, expectedPromotion.effectiveSelling.minor);

      product = await ok('ProductAdmin', 'GET', ppath);
      product = await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { saleChannelMode: 'in_store_only' },
        product.version,
      );
      const inStoreOnlyPage = await ok(
        'ProductPage',
        'GET',
        '/api/v1/storefront/products/' + product.id,
      );
      assert.equal(inStoreOnlyPage.skus[0]!.offer.saleChannel, 'in_store_only');
      assert.equal(inStoreOnlyPage.skus[0]!.offer.cartEligible, false);
      assert.ok(inStoreOnlyPage.skus[0]!.offer.selling);
      assert.equal(inStoreOnlyPage.skus[0]!.offer.availability, 'available');
      assert.ok(inStoreOnlyPage.skus[0]!.offer.cartIssues?.includes('product.in_store_only'));

      const inStoreOnlyCart = await ok('CartView', 'GET', '/api/v1/storefront/cart');
      assert.equal(inStoreOnlyCart.items.length, 1);
      assert.equal(inStoreOnlyCart.items[0]?.issue, 'in_store_only');
      assert.ok(inStoreOnlyCart.issues.includes('in_store_only'));

      const blockedQuantity = await request(
        'PATCH',
        '/api/v1/storefront/cart/items/' + inStoreOnlyCart.items[0].id,
        { quantity: 2 },
        inStoreOnlyCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(blockedQuantity.statusCode, 409);

      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/storefront/cart/items',
            { skuId: sku.id, quantity: 1 },
            ensuredCart.version,
            { origin: security.publicOrigin },
          )
        ).statusCode,
        412,
      );
      const provincePage = await ok('GeoProvincePage', 'GET', '/api/v1/storefront/geo/provinces');
      assert.equal(provincePage.items.length, 31);
      assert.equal(
        provincePage.items.some((province) => province.id === '123' && province.name === 'تهران'),
        true,
      );
      const tehranCities = await ok(
        'GeoCityPage',
        'GET',
        '/api/v1/storefront/geo/provinces/123/cities',
      );
      assert.equal(
        tehranCities.items.some((city) => city.id === '1230001001576' && city.name === 'تهران'),
        true,
      );
      const blockedCheckout = await request(
        'POST',
        '/api/v1/storefront/checkout',
        {
          cartQuoteFingerprint: inStoreOnlyCart.quoteFingerprint,
          guestName: 'Integration Guest',
          phone: '09121234567',
          email: 'guest@example.test',
          provinceId: '123',
          cityId: '1230001001576',
          addressLine1: 'Test address',
          addressLine2: null,
          postalCode: '1234567890',
          latitude: null,
          longitude: null,
        },
        inStoreOnlyCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(blockedCheckout.statusCode, 409);

      const removedInStoreOnly = await ok(
        'CartView',
        'DELETE',
        '/api/v1/storefront/cart/items/' + inStoreOnlyCart.items[0].id,
        undefined,
        inStoreOnlyCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(removedInStoreOnly.items.length, 0);

      product = await ok('ProductAdmin', 'GET', ppath);
      product = await ok(
        'ProductAdmin',
        'PATCH',
        ppath,
        { saleChannelMode: 'online_and_in_store' },
        product.version,
      );
      assert.equal(product.effectiveSaleChannel, 'online_and_in_store');

      const readdedCartResponse = await request(
        'POST',
        '/api/v1/storefront/cart/items',
        { skuId: sku.id, quantity: 1 },
        removedInStoreOnly.version,
        { origin: security.publicOrigin },
      );
      assert.equal(readdedCartResponse.statusCode, 200);
      addedCart = readdedCartResponse.json<Schemas['CartView']>();
      assert.equal(addedCart.issues.length, 0);
      assert.equal(addedCart.items[0]?.skuId, sku.id);

      // Simulate a pre-existing migrated SKU with absent gross weight. The quote
      // snapshots null, while the manual shipping method must allow the order to
      // progress without silently inventing carrier weight or transport charges.
      await sql`update sku set weight_g=null where id=${sku.id}`.execute(db);

      const invalidLocation = await request(
        'POST',
        '/api/v1/storefront/checkout',
        {
          cartQuoteFingerprint: addedCart.quoteFingerprint,
          guestName: 'Integration Guest',
          phone: '09121234567',
          email: 'guest@example.test',
          provinceId: '123',
          cityId: '1000001001101',
          addressLine1: 'خیابان تست، پلاک ۱',
          addressLine2: null,
          postalCode: '1234567890',
          latitude: null,
          longitude: null,
        },
        addedCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(invalidLocation.statusCode, 400, invalidLocation.body);

      // A recipient-only checkout must not strand an active cart after the cart changes.
      const obsoleteCheckout = await request(
        'POST',
        '/api/v1/storefront/checkout',
        {
          cartQuoteFingerprint: addedCart.quoteFingerprint,
          guestName: 'Integration Guest',
          phone: '09121234567',
          email: 'guest@example.test',
          provinceId: '123',
          cityId: '1230001001576',
          addressLine1: 'خیابان تست، پلاک ۱',
          addressLine2: null,
          postalCode: '1234567890',
          latitude: null,
          longitude: null,
        },
        addedCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(obsoleteCheckout.statusCode, 201, obsoleteCheckout.body);
      const obsoleteCheckoutId = obsoleteCheckout.json<Schemas['CheckoutAttemptView']>().id;
      const withoutItem = await ok(
        'CartView',
        'DELETE',
        '/api/v1/storefront/cart/items/' + addedCart.items[0].id,
        undefined,
        addedCart.version,
        { origin: security.publicOrigin },
      );
      addedCart = await ok(
        'CartView',
        'POST',
        '/api/v1/storefront/cart/items',
        { skuId: sku.id, quantity: 1 },
        withoutItem.version,
        { origin: security.publicOrigin },
      );

      const checkoutStartKey = randomUUID();
      const checkoutStartPayload = {
        cartQuoteFingerprint: addedCart.quoteFingerprint,
        guestName: 'Integration Guest',
        phone: '09121234567',
        email: 'guest@example.test',
        provinceId: '123',
        cityId: '1230001001576',
        addressLine1: 'خیابان تست، پلاک ۱',
        addressLine2: null,
        postalCode: '1234567890',
        latitude: null,
        longitude: null,
      };
      // Admin enforces positive weights, but imported legacy SKUs may still be weightless.
      // Restore that fixture condition before snapshotting this checkout quote.
      await sql`update sku set weight_g=null where id=${sku.id}`.execute(db);
      const checkoutResponse = await request(
        'POST',
        '/api/v1/storefront/checkout',
        checkoutStartPayload,
        addedCart.version,
        { origin: security.publicOrigin, 'idempotency-key': checkoutStartKey },
      );
      assert.equal(checkoutResponse.statusCode, 201, checkoutResponse.body);
      const abandonedCheckout = await ok(
        'CheckoutAttemptView',
        'GET',
        '/api/v1/storefront/checkout/' + obsoleteCheckoutId,
      );
      assert.equal(abandonedCheckout.state, 'abandoned');
      assert.notEqual(
        checkoutResponse.json<Schemas['CheckoutAttemptView']>().id,
        obsoleteCheckoutId,
      );
      const recoverySetCookie = String(checkoutResponse.headers['set-cookie']);
      assert.match(
        recoverySetCookie,
        /checkout_recovery=.*Path=\/; HttpOnly; SameSite=Lax; Max-Age=86400/,
      );
      if (new URL(security.publicOrigin).protocol === 'https:') {
        assert.match(recoverySetCookie, /^__Host-daromarket_checkout_recovery=.*; Secure$/);
      } else {
        assert.match(recoverySetCookie, /^dm_checkout_recovery=/);
        assert.doesNotMatch(recoverySetCookie, /; Secure/);
      }
      let checkoutAttempt = checkoutResponse.json<Schemas['CheckoutAttemptView']>();
      assert.equal(checkoutAttempt.quote.status, 'delivery_unresolved');
      const quoteWeight = await sql<{ shipping_weight_g: number | null }>`
        select shipping_weight_g from checkout_quote_line
        where quote_id=${checkoutAttempt.quote.id} order by position limit 1
      `.execute(db);
      assert.equal(
        quoteWeight.rows[0]?.shipping_weight_g,
        null,
        'Legacy weightless SKU must remain weightless in its checkout snapshot',
      );
      const recoveryStartReplay = await request(
        'POST',
        '/api/v1/storefront/checkout',
        checkoutStartPayload,
        addedCart.version,
        { origin: security.publicOrigin, 'idempotency-key': checkoutStartKey },
      );
      assert.equal(recoveryStartReplay.statusCode, 201, recoveryStartReplay.body);
      assert.equal(recoveryStartReplay.headers['idempotency-replayed'], 'true');
      assert.equal(
        recoveryStartReplay.json<Schemas['CheckoutAttemptView']>().id,
        checkoutAttempt.id,
      );
      const recoveryCookieValue = String(recoveryStartReplay.headers['set-cookie']).split(';')[0]!;
      assert.ok(
        recoveryCookieValue !== recoverySetCookie.split(';')[0],
        'Replay rotates recovery proof',
      );
      const priorQuoteId = checkoutAttempt.quote.id;
      const refreshVersion = checkoutAttempt.version;
      const refreshKey = randomUUID();
      const refreshPath = '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/refresh';
      const refreshedResponse = await request('POST', refreshPath, {}, refreshVersion, {
        origin: security.publicOrigin,
        'idempotency-key': refreshKey,
      });
      assert.equal(refreshedResponse.statusCode, 200, refreshedResponse.body);
      checkoutAttempt = refreshedResponse.json<Schemas['CheckoutAttemptView']>();
      assert.notEqual(checkoutAttempt.quote.id, priorQuoteId);
      const refreshReplay = await request('POST', refreshPath, {}, refreshVersion, {
        origin: security.publicOrigin,
        'idempotency-key': refreshKey,
      });
      assert.equal(refreshReplay.statusCode, 200, refreshReplay.body);
      assert.equal(
        refreshReplay.json<Schemas['CheckoutAttemptView']>().quote.id,
        checkoutAttempt.quote.id,
      );
      const foreignRefresh = await request('POST', refreshPath, {}, checkoutAttempt.version, {
        origin: security.publicOrigin,
        cookie: '',
      });
      assert.equal(foreignRefresh.statusCode, 404);
      const missingShippingCookie = await request(
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-options',
        undefined,
        undefined,
        { cookie: '' },
      );
      assert.equal(missingShippingCookie.statusCode, 404, 'Shipping requires owned cart session');
      assert.equal(
        (await request('GET', '/api/v1/storefront/checkout/' + randomUUID() + '/shipping-options'))
          .statusCode,
        404,
        'Unknown checkout cannot reveal shipping options',
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
            undefined,
            undefined,
            { cookie: recoveryCookieValue + '; ' + recoveryCookieValue },
          )
        ).statusCode,
        404,
        'Duplicate recovery cookie is rejected even for an owned checkout',
      );
      assert.equal(
        (await request('GET', '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result'))
          .statusCode,
        404,
        'Recovery capability exists before commit but cannot fabricate an order result',
      );
      assert.equal(checkoutAttempt.quote.lines[0]?.skuId, sku.id);
      const checkoutRead = await ok(
        'CheckoutAttemptView',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id,
      );
      assert.equal(checkoutRead.id, checkoutAttempt.id);
      assert.equal(checkoutRead.phone, '09121234567');

      // Simulate another live runner: Integration must never deactivate its fixture.
      const concurrentE2eMethodId = randomUUID();
      await sql`
        insert into shipping_method(id,code,name,status,tracking_enabled,eta_min_days,eta_max_days)
        values(${concurrentE2eMethodId},${'e2e_standard_parallel_' + suffix},
          'Concurrent E2E fixture','active',true,1,2)
      `.execute(db);
      await sql`
        update shipping_rate set status='inactive',updated_at=now()
        where method_id in (select id from shipping_method where code like 'integration-%')
          and status<>'inactive'
      `.execute(db);
      // Integration owns only its own shipping fixtures. An E2E checkout may be
      // running concurrently, so its e2e_standard_ methods must stay active.
      await sql`
        update shipping_method set status='inactive',updated_at=now()
        where code like 'integration-%' and status<>'inactive'
      `.execute(db);
      const concurrentE2eStatus = await sql<{ status: string }>`
        select status from shipping_method where id=${concurrentE2eMethodId}
      `.execute(db);
      await sql`
        update shipping_method set status='inactive',updated_at=now()
        where id=${concurrentE2eMethodId}
      `.execute(db);
      assert.equal(
        concurrentE2eStatus.rows[0]?.status,
        'active',
        'Integration must not deactivate a concurrently running E2E shipping fixture',
      );
      await sql`
        update shipping_zone set status='inactive',updated_at=now()
        where name like 'Integration Tehran %' and status<>'inactive'
      `.execute(db);
      const shippingZoneId = randomUUID();
      const shippingMethodId = randomUUID();
      const shippingRateId = randomUUID();
      await sql`
        insert into shipping_zone(id,name)
        values(${shippingZoneId},${'Integration Tehran ' + suffix})
      `.execute(db);
      await sql`
        insert into shipping_zone_location(id,zone_id,province,city)
        values(${randomUUID()},${shippingZoneId},'تهران','تهران')
      `.execute(db);
      await sql`
        insert into shipping_method(
          id,code,name,description,icon_media_asset_id,sort_order,
          tracking_enabled,eta_min_days,eta_max_days
        ) values(
          ${shippingMethodId},${'integration-' + suffix},'ارسال تست',
          'تحویل تستی با توضیح قابل مدیریت',${upload.assetId},7,true,1,2
        )
      `.execute(db);
      await sql`
        insert into shipping_rate(id,zone_id,method_id,amount_irr,status)
        values(${shippingRateId},${shippingZoneId},${shippingMethodId},0,'active')
      `.execute(db);
      // Migration 0077 seeds rates only for zones present at migration time.
      // A fresh CI database has none: own both overlapping fallback rates here.
      const overlappingZoneId = randomUUID();
      await sql`insert into shipping_zone(id,name)
        values(${overlappingZoneId},${'Integration Tehran overlap ' + suffix})`.execute(db);
      await sql`insert into shipping_zone_location(id,zone_id,province,city)
        select ${randomUUID()},${overlappingZoneId},province,city
        from shipping_zone_location where zone_id=${shippingZoneId}`.execute(db);
      for (const zoneId of [shippingZoneId, overlappingZoneId]) {
        const manualRate = await sql<{ id: string }>`
          insert into shipping_rate(id,zone_id,method_id,amount_irr,status)
          select ${randomUUID()},${zoneId},id,0,'active'
          from shipping_method where code='manual_weight_review' and status='active'
          returning id
        `.execute(db);
        assert.equal(manualRate.rows.length, 1, 'manual shipping fixture must exist');
      }
      const shippingOptions = await ok(
        'ShippingOptionPage',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-options',
      );
      // This legacy test SKU intentionally has no gross shipping weight.
      // Active overlapping shipping zones must surface one, not dozens, of the
      // explicit customer-approved manual handling choice.
      const manualReviewOptions = shippingOptions.items.filter(
        (option) => option.code === 'manual_weight_review',
      );
      assert.equal(
        manualReviewOptions.length,
        1,
        'manual review fallback must survive the bounded options list exactly once',
      );
      assert.equal(manualReviewOptions[0]?.pricingSource, 'static');
      assert.equal(manualReviewOptions[0]?.amountIrr, '0');
      const configuredShipping = shippingOptions.items.find(
        (option) => option.rateId === shippingRateId,
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-options',
          )
        ).headers['cache-control'],
        'no-store',
        'Recipient and quote-dependent shipping must not be cached by shared intermediaries',
      );
      assert.ok(configuredShipping, 'newly configured shipping rate is available');
      assert.equal(configuredShipping.description, 'تحویل تستی با توضیح قابل مدیریت');
      assert.equal(configuredShipping.icon?.assetId, upload.assetId);
      assert.equal(configuredShipping.sortOrder, 7);
      assert.equal(configuredShipping.pricingSource, 'static');

      // An Admin can disable a provider method or its rate after a quote was
      // displayed. Both GET and POST must re-check the current publication state.
      await sql`update shipping_method set status='inactive',updated_at=now()
        where id=${shippingMethodId}`.execute(db);
      const disabledMethodOptions = await ok(
        'ShippingOptionPage',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-options',
      );
      assert.equal(
        disabledMethodOptions.items.some((option) => option.rateId === shippingRateId),
        false,
        'Disabled shipping method must not remain publicly discoverable',
      );
      const disabledMethodSelection = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-selection',
        { rateId: shippingRateId, quotedAmountIrr: configuredShipping.amountIrr },
        checkoutAttempt.version,
        { origin: security.publicOrigin },
      );
      assert.equal(
        disabledMethodSelection.statusCode,
        404,
        'Disabled method selection is rejected',
      );
      await sql`update shipping_method set status='active',updated_at=now()
        where id=${shippingMethodId}`.execute(db);

      await sql`update shipping_rate set status='inactive',updated_at=now()
        where id=${shippingRateId}`.execute(db);
      const disabledRateOptions = await ok(
        'ShippingOptionPage',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-options',
      );
      assert.equal(
        disabledRateOptions.items.some((option) => option.rateId === shippingRateId),
        false,
        'Disabled shipping rate must not remain publicly discoverable',
      );
      const disabledRateSelection = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-selection',
        { rateId: shippingRateId, quotedAmountIrr: configuredShipping.amountIrr },
        checkoutAttempt.version,
        { origin: security.publicOrigin },
      );
      assert.equal(disabledRateSelection.statusCode, 404, 'Disabled rate selection is rejected');
      await sql`update shipping_rate set status='active',updated_at=now()
        where id=${shippingRateId}`.execute(db);

      // The rate can also change between displaying and selecting an option.
      // The server must reject the stale quoted amount rather than silently
      // charge an updated delivery price.
      await sql`update shipping_rate set amount_irr=100000,updated_at=now()
        where id=${shippingRateId}`.execute(db);
      const changedPriceSelection = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-selection',
        { rateId: shippingRateId, quotedAmountIrr: configuredShipping.amountIrr },
        checkoutAttempt.version,
        { origin: security.publicOrigin },
      );
      assert.equal(changedPriceSelection.statusCode, 412, 'Stale shipping cost must fail closed');
      await sql`update shipping_rate set amount_irr=0,updated_at=now()
        where id=${shippingRateId}`.execute(db);

      const selectionResponse = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/shipping-selection',
        { rateId: shippingRateId, quotedAmountIrr: configuredShipping.amountIrr },
        checkoutAttempt.version,
        { origin: security.publicOrigin },
      );
      assert.equal(selectionResponse.statusCode, 200, selectionResponse.body);
      const shippingSelection = selectionResponse.json<Schemas['ShippingSelectionResult']>();
      const readyCheckout = await ok(
        'CheckoutAttemptView',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id,
      );
      assert.equal(readyCheckout.quote.status, 'ready');
      assert.equal(readyCheckout.quote.shippingMethodCode, 'integration-' + suffix);
      assert.equal(
        readyCheckout.quote.shippingMethodDescription,
        'تحویل تستی با توضیح قابل مدیریت',
      );
      await sql`update promotion_campaign set status='retired',retired_at=now() where id=${campaignId}`.execute(
        db,
      );
      const stalePromotionOrder = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/order',
        { quoteFingerprint: readyCheckout.quote.quoteFingerprint },
        shippingSelection.attemptVersion,
        { origin: security.publicOrigin },
      );
      assert.equal(
        stalePromotionOrder.statusCode,
        412,
        'Changed campaign must invalidate the checkout quote',
      );
      await sql`update promotion_campaign set status='active',retired_at=null where id=${campaignId}`.execute(
        db,
      );
      const orderKey = randomUUID();
      const orderResponse = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/order',
        { quoteFingerprint: readyCheckout.quote.quoteFingerprint },
        shippingSelection.attemptVersion,
        { origin: security.publicOrigin, 'idempotency-key': orderKey },
      );
      assert.equal(orderResponse.statusCode, 201, orderResponse.body);
      const orderCreated = orderResponse.json<Schemas['CheckoutOrderResult']>();
      assert.equal(orderCreated.orderStatus, 'pending');
      assert.equal(orderCreated.paymentStatus, 'unpaid');
      assert.equal(orderCreated.totalIrr, checkoutAttempt.quote.subtotalIrr);
      assert.equal(orderCreated.totalIrr, expectedPromotion.effectiveSelling.minor);
      const recoveredOrder = await ok(
        'CustomerAccountOrder',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
      );
      assert.equal(recoveredOrder.id, orderCreated.orderId);
      assert.equal(recoveredOrder.orderNumber, orderCreated.orderNumber);
      assert.equal(recoveredOrder.totalIrr, orderCreated.totalIrr);
      assert.equal(recoveredOrder.checkoutId, checkoutAttempt.id);
      assert.equal(recoveredOrder.lines?.[0]?.title, readyCheckout.quote.lines[0]?.title);
      assert.equal(
        recoveredOrder.deliveryAddress?.addressLine1,
        checkoutAttempt.address.addressLine1,
      );
      const adminOrder = await ok(
        'OrderDetailAdmin',
        'GET',
        '/api/v1/admin/orders/' + orderCreated.orderId,
      );
      assert.equal(adminOrder.deliveryAddress?.postalCode, checkoutAttempt.address.postalCode);
      const shipmentSearch = await ok(
        'OrderAdminPage',
        'GET',
        '/api/v1/admin/orders?shipmentStatus=all&shipmentQuery=' +
          encodeURIComponent(orderCreated.orderNumber),
      );
      assert.deepEqual(
        shipmentSearch.items.map((item) => item.id),
        [orderCreated.orderId],
      );
      const missingShipment = await ok(
        'OrderAdminPage',
        'GET',
        '/api/v1/admin/orders?shipmentStatus=all&shipmentQuery=' + randomUUID(),
      );
      assert.equal(missingShipment.items.length, 0);
      // A valid customer session can recover its own order without the guest cookie.
      // Restore the guest fixture's owner in the same transaction after the assertions.
      const issuedCustomer = await writeTransaction(db, (tx) =>
        createOtpChallenge(
          tx,
          security.key,
          '091' + String((randomBytes(4).readUInt32BE() % 90000000) + 10000000),
        ),
      );
      const verifiedCustomer = await writeTransaction(db, (tx) =>
        verifyOtpChallenge(tx, security.key, issuedCustomer.view.challengeId, issuedCustomer.code),
      );
      assert.equal(verifiedCustomer.ok, true);
      if (!verifiedCustomer.ok) throw new Error('Customer fixture was not verified');
      const customerCookie = sessionCookie(verifiedCustomer.token, security.publicOrigin);
      await assert.rejects(
        readTransaction(db, (tx) =>
          getCheckoutOrderResult(
            tx,
            security.key,
            customerCookie,
            security.publicOrigin,
            checkoutAttempt.id,
          ),
        ),
        (error: unknown) =>
          error instanceof Error && 'code' in error && error.code === 'ResourceNotFound',
      );
      await writeTransaction(db, async (tx) => {
        await sql`update commerce_order set customer_id=${verifiedCustomer.account.customerId} where id=${orderCreated.orderId}`.execute(
          tx,
        );
        const own = await getCheckoutOrderResult(
          tx,
          security.key,
          customerCookie,
          security.publicOrigin,
          checkoutAttempt.id,
        );
        assert.equal(own.id, orderCreated.orderId);
        await sql`update commerce_order set customer_id=null where id=${orderCreated.orderId}`.execute(
          tx,
        );
      });
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
            undefined,
            undefined,
            { cookie: recoverySetCookie.split(';')[0]! },
          )
        ).statusCode,
        404,
        'Idempotent checkout start replay must revoke its previously issued recovery proof',
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + randomUUID() + '/result',
            undefined,
            undefined,
            { cookie: recoveryCookieValue },
          )
        ).statusCode,
        404,
        'Another attempt id is not authorized by this checkout proof',
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
            undefined,
            undefined,
            {
              cookie:
                recoveryCookieValue.split('=')[0] + '=' + Buffer.alloc(32, 7).toString('base64url'),
            },
          )
        ).statusCode,
        404,
        'Invalid proof is rejected',
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
            undefined,
            undefined,
            { cookie: '' },
          )
        ).statusCode,
        404,
        'Order number or attempt id without the opaque recovery capability grants no access',
      );
      const orderShippingSnapshot = (
        await sql<{ description: string | null; shipping: string }>`
          select shipping_method_description description,shipping_irr::text shipping
          from commerce_order where id=${orderCreated.orderId}
        `.execute(db)
      ).rows[0]!;
      assert.equal(orderShippingSnapshot.description, 'تحویل تستی با توضیح قابل مدیریت');
      assert.equal(orderShippingSnapshot.shipping, configuredShipping.amountIrr);
      const replay = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/order',
        { quoteFingerprint: readyCheckout.quote.quoteFingerprint },
        shippingSelection.attemptVersion,
        { origin: security.publicOrigin, 'idempotency-key': orderKey },
      );
      assert.equal(replay.statusCode, 201, replay.body);
      assert.equal(replay.headers['idempotency-replayed'], 'true');
      assert.deepEqual(replay.json(), orderCreated);
      const foreignReplay = await request(
        'POST',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/order',
        { quoteFingerprint: readyCheckout.quote.quoteFingerprint },
        shippingSelection.attemptVersion,
        { origin: security.publicOrigin, 'idempotency-key': orderKey, cookie: '' },
      );
      assert.equal(foreignReplay.statusCode, 404, 'Replay must still require cart ownership');
      const freshCart = await ok(
        'CartView',
        'POST',
        '/api/v1/storefront/cart',
        undefined,
        undefined,
        { origin: security.publicOrigin },
      );
      assert.notEqual(freshCart.id, addedCart.id);
      assert.equal(freshCart.state, 'active');
      const recoveredAfterNewCart = await ok(
        'CustomerAccountOrder',
        'GET',
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result',
      );
      assert.equal(
        recoveredAfterNewCart.id,
        orderCreated.orderId,
        'A subsequent Cart must not destroy the checkout recovery capability',
      );

      const storedRecovery = (
        await sql<{ token_hash: Buffer; issued_at: Date; expires_at: Date }>`
          select token_hash,issued_at,expires_at from checkout_recovery_proof
          where attempt_id=${checkoutAttempt.id} and revoked_at is null
        `.execute(db)
      ).rows[0]!;
      assert.equal(storedRecovery.token_hash.length, 32);
      assert.notEqual(
        storedRecovery.token_hash.toString('base64url'),
        recoveryCookieValue.split('=')[1],
        'Raw recovery proof must never be stored',
      );
      const resultPath = '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/result';
      await sql`update checkout_recovery_proof
        set issued_at=transaction_timestamp() - interval '2 seconds',
            expires_at=transaction_timestamp() - interval '1 second'
        where attempt_id=${checkoutAttempt.id} and revoked_at is null`.execute(db);
      assert.equal(
        (await request('GET', resultPath)).statusCode,
        404,
        'A cookie that has not yet expired in the browser must still fail after server expiry',
      );
      await sql`update checkout_recovery_proof
        set issued_at=${storedRecovery.issued_at},expires_at=${storedRecovery.expires_at}
        where attempt_id=${checkoutAttempt.id} and revoked_at is null`.execute(db);
      assert.equal(
        (await request('GET', resultPath)).statusCode,
        200,
        'Restoring the isolated test fixture allows same-browser retry',
      );
      const revoked = await writeTransaction(db, (tx) =>
        revokeCheckoutRecoveryProof(
          tx,
          checkoutAttempt.id,
          'integration-test',
          'scoped-revocation',
        ),
      );
      assert.equal(revoked, true);
      assert.equal(
        (await request('GET', resultPath)).statusCode,
        404,
        'Revoked recovery proof must be denied while its browser cookie remains',
      );
      await sql`update checkout_recovery_proof
        set revoked_at=null,revoked_by=null,revoke_reason=null
        where attempt_id=${checkoutAttempt.id} and revoked_by='integration-test'`.execute(db);
      assert.equal((await request('GET', resultPath)).statusCode, 200);

      const freshAdd = await ok(
        'CartView',
        'POST',
        '/api/v1/storefront/cart/items',
        { skuId: sku.id, quantity: 1 },
        freshCart.version,
        { origin: security.publicOrigin },
      );
      assert.equal(freshAdd.items[0]!.skuId, sku.id);
      await sql`update promotion_campaign set status='retired',retired_at=now()
        where id=${campaignId}`.execute(db);
      const held = (
        await sql<{ state: string; reserved: string }>`
          select r.state,a.reserved::text reserved
          from inventory_reservation r
          join inventory_reservation_line rl on rl.reservation_id=r.id
          join inventory_account a on a.id=rl.account_id
          where r.id=${orderCreated.reservationId}
        `.execute(db)
      ).rows[0]!;
      assert.equal(held.state, 'held');
      assert.ok(BigInt(held.reserved) >= 1n);

      const paymentRecoveryPath =
        '/api/v1/storefront/checkout/' + checkoutAttempt.id + '/payment-result';
      const initialRecovery = await ok('CheckoutPaymentRecovery', 'GET', paymentRecoveryPath);
      assert.equal(initialRecovery.attemptState, null);
      assert.equal(initialRecovery.redirectUrl, null);
      const paymentAttempt = await writeTransaction(db, (tx) =>
        createPaymentAttempt(
          tx,
          orderCreated.orderId,
          'test_provider',
          'integration-payment-' + suffix,
        ),
      );
      const pendingRecovery = await ok('CheckoutPaymentRecovery', 'GET', paymentRecoveryPath);
      assert.equal(pendingRecovery.attemptState, 'created');
      assert.equal(pendingRecovery.redirectUrl, null);
      await assert.rejects(
        writeTransaction(db, (tx) =>
          createPaymentAttempt(
            tx,
            orderCreated.orderId,
            'test_provider',
            'new-pending-key-' + suffix,
          ),
        ),
        /Conflict/,
      );
      const failedPayment = await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'failure-' + suffix,
          attemptId: paymentAttempt.id,
          providerReference: 'failed-ref-' + suffix,
          outcome: 'failed',
          payloadHash: 'f'.repeat(64),
          failureCode: 'integration_failure',
        }),
      );
      assert.equal(failedPayment.state, 'failed');
      assert.equal(
        (await ok('CheckoutPaymentRecovery', 'GET', paymentRecoveryPath)).attemptState,
        'failed',
      );
      const paymentFailureNotification = (
        await sql<{ count: string }>`
          select count(*)::text count from admin_notification
          where dedupe_key=${'payment-failed:test_provider:failure-' + suffix}
        `.execute(db)
      ).rows[0]!;
      assert.equal(paymentFailureNotification.count, '1');
      await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'failure-' + suffix,
          attemptId: paymentAttempt.id,
          providerReference: 'failed-ref-' + suffix,
          outcome: 'failed',
          payloadHash: 'f'.repeat(64),
          failureCode: 'integration_failure',
        }),
      );
      // A persisted Digipay redirect may be resumed only by the checkout owner,
      // only on the allowlisted PSP host, and never after a confirmed failure.
      const digipayAttempt = await writeTransaction(db, (tx) =>
        createPaymentAttempt(
          tx,
          orderCreated.orderId,
          'digipay-upg',
          'integration-digipay-' + suffix,
        ),
      );
      const digipayTicket = 'v2:' + randomUUID().replaceAll('-', '');
      const validDigipayUrl = 'https://uatweb.mydigipay.info/web-pay/tgs/' + digipayTicket;
      await sql`update payment_attempt
        set state='redirect_pending',
          provider_reference=${digipayTicket},
          provider_redirect_url=${validDigipayUrl}
        where id=${digipayAttempt.id}`.execute(db);
      const recoveryCookie = [...cookies].map(([k, v]) => k + '=' + v).join('; ');
      const digipayConfig = {
        ...config,
        digipay: { ...config.digipay, enabled: true, mode: 'uat' as const },
      };
      const readDigipay = (value: typeof config = digipayConfig) =>
        readTransaction(db, (tx) =>
          readPaymentRecovery(tx, value, security, recoveryCookie, checkoutAttempt.id),
        );
      assert.equal((await readDigipay()).redirectUrl, validDigipayUrl);
      assert.equal(
        (await readDigipay({ ...config, digipay: { ...config.digipay, enabled: false } }))
          .redirectUrl,
        null,
      );
      await sql`update payment_attempt set provider_redirect_url=${'https://malicious.test/web-pay/fake'}
        where id=${digipayAttempt.id}`.execute(db);
      assert.equal((await readDigipay()).redirectUrl, null);
      await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'digipay-upg',
          externalEventId: 'digipay-failure-' + suffix,
          attemptId: digipayAttempt.id,
          providerReference: digipayTicket,
          outcome: 'failed',
          payloadHash: 'd'.repeat(64),
        }),
      );
      assert.equal((await readDigipay()).redirectUrl, null);
      const paymentRetryAttempt = await writeTransaction(db, (tx) =>
        createPaymentAttempt(
          tx,
          orderCreated.orderId,
          'test_provider',
          'integration-payment-retry-' + suffix,
        ),
      );
      const capturedPayment = await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'capture-' + suffix,
          attemptId: paymentRetryAttempt.id,
          providerReference: 'provider-ref-' + suffix,
          outcome: 'captured',
          payloadHash: 'a'.repeat(64),
        }),
      );
      assert.equal(capturedPayment.state, 'captured');
      const duplicateCapture = await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'capture-' + suffix,
          attemptId: paymentRetryAttempt.id,
          providerReference: 'provider-ref-' + suffix,
          outcome: 'captured',
          payloadHash: 'a'.repeat(64),
        }),
      );
      assert.equal(duplicateCapture.state, 'captured');
      const paymentOrder = (
        await sql<{ payment_status: string; status: string }>`
          select payment_status,status from commerce_order where id=${orderCreated.orderId}
        `.execute(db)
      ).rows[0]!;
      assert.equal(paymentOrder.payment_status, 'paid');
      assert.equal(paymentOrder.status, 'confirmed');
      const categoryBestSellingAfterSale = await ok(
        'CategoryPage',
        'GET',
        '/api/v1/storefront/categories/' + category.id + '/page?sort=bestSelling',
      );
      assert.equal(categoryBestSellingAfterSale.items[0]!.id, product.id);
      const brandBestSellingAfterSale = await ok(
        'BrandPage',
        'GET',
        '/api/v1/storefront/brands/' + brand.id + '/page?sort=bestSelling',
      );
      assert.equal(brandBestSellingAfterSale.items[0]!.id, product.id);
      const searchBestSellingAfterSale = await ok(
        'SearchPage',
        'GET',
        '/api/v1/storefront/search/products?q=' + encodeURIComponent(suffix) + '&sort=bestSelling',
      );
      assert.equal(searchBestSellingAfterSale.items[0]!.id, product.id);
      const committed = (
        await sql<{ state: string }>`
          select state from inventory_reservation where id=${orderCreated.reservationId}
        `.execute(db)
      ).rows[0]!;
      assert.equal(committed.state, 'committed');
      const paymentPage = await ok('PaymentAdminPage', 'GET', '/api/v1/admin/payments');
      assert.ok(paymentPage.items.some((item) => item.id === capturedPayment.id));
      assert.equal(typeof paymentPage.pageInfo.hasNextPage, 'boolean');
      assert.ok(
        paymentPage.pageInfo.nextCursor === null ||
          typeof paymentPage.pageInfo.nextCursor === 'string',
      );
      assert.equal(
        (await request('GET', '/api/v1/admin/payments?limit=1&cursor=invalid')).statusCode,
        400,
      );
      const customerPage = await ok('CustomerAdminPage', 'GET', '/api/v1/admin/customers?limit=1');
      assert.ok(customerPage.items.length <= 1);
      assert.equal(typeof customerPage.pageInfo.hasNextPage, 'boolean');
      assert.ok(
        customerPage.pageInfo.nextCursor === null ||
          typeof customerPage.pageInfo.nextCursor === 'string',
      );
      assert.equal(
        (await request('GET', '/api/v1/admin/customers?limit=1&cursor=invalid')).statusCode,
        400,
      );
      const notificationPage = await ok(
        'AdminNotificationPage',
        'GET',
        '/api/v1/admin/notifications?includeRead=true&limit=1',
      );
      assert.ok(notificationPage.items.length <= 1);
      assert.equal(typeof notificationPage.unreadCount, 'number');
      assert.equal(typeof notificationPage.pageInfo.hasNextPage, 'boolean');
      assert.ok(
        notificationPage.pageInfo.nextCursor === null ||
          typeof notificationPage.pageInfo.nextCursor === 'string',
      );
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/admin/notifications?includeRead=true&limit=1&cursor=invalid',
          )
        ).statusCode,
        400,
      );
      const orderPage = await ok('OrderAdminPage', 'GET', '/api/v1/admin/orders?limit=1');
      assert.ok(orderPage.items.length <= 1);
      assert.equal(typeof orderPage.pageInfo.hasNextPage, 'boolean');
      assert.ok(
        orderPage.pageInfo.nextCursor === null || typeof orderPage.pageInfo.nextCursor === 'string',
      );
      assert.equal(
        (await request('GET', '/api/v1/admin/orders?limit=1&cursor=invalid')).statusCode,
        400,
      );

      const orderBeforeRefund = await ok(
        'OrderDetailAdmin',
        'GET',
        '/api/v1/admin/orders/' + orderCreated.orderId,
      );
      const cancellation = await ok(
        'OrderCancellationResult',
        'POST',
        '/api/v1/admin/orders/' + orderCreated.orderId + '/cancel',
        { reason: 'Integration full refund' },
        orderBeforeRefund.version,
      );
      assert.equal(cancellation.order.paymentStatus, 'refund_pending');
      assert.equal(cancellation.refund?.state, 'pending');
      const failedRefund = await writeTransaction(db, (tx) =>
        applyRefundProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'refund-failed-' + suffix,
          refundId: cancellation.refund!.id,
          providerRefundReference: 'refund-failed-ref-' + suffix,
          outcome: 'failed',
          payloadHash: 'c'.repeat(64),
          failureCode: 'integration_refund_failure',
        }),
      );
      assert.equal(failedRefund.state, 'failed');
      const refundFailureNotification = (
        await sql<{ count: string }>`
          select count(*)::text count from admin_notification
          where dedupe_key=${'refund-failed:test_provider:refund-failed-' + suffix}
        `.execute(db)
      ).rows[0]!;
      assert.equal(refundFailureNotification.count, '1');
      const refunded = await writeTransaction(db, (tx) =>
        applyRefundProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'refund-' + suffix,
          refundId: cancellation.refund!.id,
          providerRefundReference: 'refund-ref-' + suffix,
          outcome: 'succeeded',
          payloadHash: 'b'.repeat(64),
        }),
      );
      assert.equal(refunded.state, 'succeeded');
      const duplicateRefund = await writeTransaction(db, (tx) =>
        applyRefundProviderEvent(tx, {
          providerCode: 'test_provider',
          externalEventId: 'refund-' + suffix,
          refundId: cancellation.refund!.id,
          providerRefundReference: 'refund-ref-' + suffix,
          outcome: 'succeeded',
          payloadHash: 'b'.repeat(64),
        }),
      );
      assert.equal(duplicateRefund.state, 'succeeded');
      const refundedOrder = await ok(
        'OrderDetailAdmin',
        'GET',
        '/api/v1/admin/orders/' + orderCreated.orderId,
      );
      assert.equal(refundedOrder.paymentStatus, 'refunded');
      assert.equal(refundedOrder.status, 'cancelled');
      const restored = (
        await sql<{ state: string }>`
          select state from inventory_reservation where id=${orderCreated.reservationId}
        `.execute(db)
      ).rows[0]!;
      assert.equal(restored.state, 'restored');
      const paymentDetail = await ok(
        'PaymentDetailAdmin',
        'GET',
        '/api/v1/admin/payments/' + capturedPayment.id,
      );
      assert.equal(paymentDetail.state, 'refunded');
      assert.equal(paymentDetail.refunds[0]?.state, 'succeeded');

      const ledger = await ok(
        'InventoryLedgerPage',
        'GET',
        '/api/v1/admin/inventory/ledger?limit=25',
      );
      assert.ok(ledger.items.some((item) => item.accountId === account.id));
      assert.ok(BigInt(ledger.totalAvailable) >= 0n);
      assert.equal(typeof ledger.pageInfo.hasNextPage, 'boolean');
      assert.ok(
        ledger.pageInfo.nextCursor === null || typeof ledger.pageInfo.nextCursor === 'string',
      );
      const filteredLedger = await ok(
        'InventoryLedgerPage',
        'GET',
        '/api/v1/admin/inventory/ledger?limit=25&reason=refund_restore',
      );
      assert.ok(filteredLedger.items.every((item) => item.reasonCode === 'refund_restore'));
      assert.equal(
        (await request('GET', '/api/v1/admin/inventory/ledger?cursor=invalid')).statusCode,
        400,
      );
      assert.equal(
        (
          await request(
            'POST',
            '/api/v1/admin/media/' + upload.assetId + '/retire',
            { reason: 'Referenced asset' },
            asset.version,
          )
        ).statusCode,
        409,
      );
      const cursorPage = await ok('ProductAdminPage', 'GET', '/api/v1/admin/products?limit=1');
      assert.ok(cursorPage.pageInfo.nextCursor);
      const next = await ok(
        'ProductAdminPage',
        'GET',
        '/api/v1/admin/products?limit=1&cursor=' +
          encodeURIComponent(cursorPage.pageInfo.nextCursor),
      );
      assert.notEqual(next.items[0]?.id, cursorPage.items[0]?.id);
      assert.equal(
        (
          await request(
            'GET',
            '/api/v1/admin/products?limit=1&cursor=' +
              encodeURIComponent(cursorPage.pageInfo.nextCursor + 'x'),
          )
        ).statusCode,
        400,
      );
      await t.test(
        'media failure, durable pending work, stale lease, replay and orphan cleanup',
        async () => {
          await worker.close();
          await boss.offWork('product-slice');
          const broken = Buffer.concat([
            Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
            Buffer.alloc(20),
            Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]),
          ]);
          const bad = await ok(
            'UploadAuthorization',
            'POST',
            '/api/v1/admin/media/upload-intents',
            { filename: 'broken.png', contentType: 'image/png', sizeBytes: broken.length },
          );
          assert.equal(
            (
              await request('PUT', bad.uploadUrl, Buffer.alloc(broken.length), undefined, {
                'content-type': 'image/png',
              })
            ).statusCode,
            400,
            'Spoofed source rejected before storage',
          );
          const saved = await request('PUT', bad.uploadUrl, broken, undefined, {
            'content-type': 'image/png',
          });
          assert.equal(saved.statusCode, 200);
          await ok('Pending', 'POST', '/api/v1/admin/media/' + bad.assetId + '/finalize', {
            uploadIntentId: bad.uploadIntentId,
            ...saved.json<Schemas['UploadReceipt']>(),
          });
          const delivery = (
            await sql<{
              id: string;
              event_id: string;
            }>`select d.id,d.event_id from outbox_delivery d join outbox_event e on e.id=d.event_id where e.aggregate_id=${bad.assetId} and d.consumer_code='media.processor'`.execute(
              db,
            )
          ).rows[0]!;
          assert.equal(
            (
              await sql<{
                state: string;
              }>`select state from outbox_delivery where id=${delivery.id}`.execute(db)
            ).rows[0]!.state,
            'pending',
            'Worker stop leaves committed required delivery pending',
          );
          const claim = (await claimDeliveries(db)).find((d) => d.deliveryId === delivery.id)!;
          assert.ok(claim);
          await sql`update outbox_delivery set leased_until=now()-interval '1 second' where id=${delivery.id}`.execute(
            db,
          );
          const reclaimed = (await claimDeliveries(db)).find((d) => d.deliveryId === delivery.id)!;
          assert.ok(reclaimed);
          assert.notEqual(reclaimed.leaseToken, claim.leaseToken);
          await sql`update outbox_delivery set state='enqueued',leased_until=now()-interval '1 second' where id=${delivery.id}`.execute(
            db,
          );
          assert.equal(
            (await claimDeliveries(db)).some((item) => item.deliveryId === delivery.id),
            false,
            'Durably enqueued work is owned by the queue and must not be relay-reclaimed',
          );
          await sql`update outbox_delivery set state='leased',lease_token=${reclaimed.leaseToken},leased_until=now()+interval '60 seconds' where id=${delivery.id}`.execute(
            db,
          );
          await consumeDelivery(db, media, claim);
          assert.equal(
            (await ok('MediaAdmin', 'GET', '/api/v1/admin/media/' + bad.assetId)).state,
            'quarantined',
            'Expired claim has no effect',
          );
          await consumeDelivery(db, media, reclaimed);
          assert.equal(
            (await ok('MediaAdmin', 'GET', '/api/v1/admin/media/' + bad.assetId)).state,
            'failed',
          );
          const job = await ok(
            'JobViewPage',
            'GET',
            '/api/v1/admin/job-deliveries?state=dead_letter',
          );
          assert.ok(job.items.some((j) => j.id === delivery.id));
          const dead = job.items.find((j) => j.id === delivery.id)!;
          await ok(
            'JobView',
            'POST',
            '/api/v1/admin/job-deliveries/' + delivery.id + '/actions',
            { action: 'replay', reason: 'Verify controlled replay keeps immutable payload' },
            dead.version,
          );
          const retry = (await claimDeliveries(db)).find((d) => d.deliveryId === delivery.id)!;
          await consumeDelivery(db, media, retry);
          assert.equal(
            (
              await sql<{
                state: string;
              }>`select state from outbox_delivery where id=${delivery.id}`.execute(db)
            ).rows[0]!.state,
            'dead_letter',
          );
          const orphan = await ok(
            'UploadAuthorization',
            'POST',
            '/api/v1/admin/media/upload-intents',
            { filename: 'orphan.png', contentType: 'image/png', sizeBytes: bytes.length },
          );
          assert.equal(
            (
              await request('PUT', orphan.uploadUrl, bytes, undefined, {
                'content-type': 'image/png',
              })
            ).statusCode,
            200,
          );
          await sql`update media_upload_intent set expires_at=now()-interval '2 minutes' where asset_id=${orphan.assetId}`.execute(
            db,
          );
          await sweepExpiredUploads(db);
          assert.equal(
            (await ok('MediaAdmin', 'GET', '/api/v1/admin/media/' + orphan.assetId)).state,
            'retiring',
          );
          const cleanup = (
            await sql<{
              id: string;
            }>`select d.id from outbox_delivery d join outbox_event e on e.id=d.event_id where e.aggregate_id=${orphan.assetId} and d.consumer_code='media.cleanup'`.execute(
              db,
            )
          ).rows[0]!;
          const cleanupClaim = (await claimDeliveries(db)).find(
            (d) => d.deliveryId === cleanup.id,
          )!;
          assert.ok(cleanupClaim);
          await consumeDelivery(db, media, cleanupClaim);
          assert.equal(
            (await ok('MediaAdmin', 'GET', '/api/v1/admin/media/' + orphan.assetId)).state,
            'deleted',
          );
          await consumeDelivery(db, media, cleanupClaim);
          await sql`update outbox_delivery set state='enqueued',completed_at=null,lease_token=${cleanupClaim.leaseToken},leased_until=now()+interval '60 seconds' where id=${cleanup.id}`.execute(
            db,
          );
          await consumeDelivery(db, media, cleanupClaim);
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from consumer_receipt where event_id=${cleanupClaim.eventId} and consumer_code='media.cleanup'`.execute(
                db,
              )
            ).rows[0]!.n,
            '1',
          );
          assert.equal(
            (
              await request(
                'POST',
                ppath + '/media',
                { assetId: orphan.assetId, alt: 'Retired' },
                (await ok('ProductAdmin', 'GET', ppath)).version,
              )
            ).statusCode,
            409,
          );
        },
      );
      for (const path of [
        '/api/v1/admin/job-deliveries',
        '/api/v1/admin/audit-log?from=' +
          encodeURIComponent(new Date(Date.now() - 3600000).toISOString()) +
          '&to=' +
          encodeURIComponent(new Date(Date.now() + 1000).toISOString()) +
          '&purpose=query-budget',
      ]) {
        const separator = path.includes('?') ? '&' : '?';
        let before = queryCount;
        const small = await request('GET', path + separator + 'limit=1');
        assert.equal(small.statusCode, 200, small.body);
        const smallCount = queryCount - before;
        before = queryCount;
        const large = await request('GET', path + separator + 'limit=25');
        assert.equal(large.statusCode, 200, large.body);
        assert.equal(
          queryCount - before,
          smallCount,
          'Operations SQL budget must not grow with page size',
        );
      }
      const audit = await ok(
        'AuditViewPage',
        'GET',
        '/api/v1/admin/audit-log?from=' +
          encodeURIComponent(new Date(Date.now() - 3600000).toISOString()) +
          '&to=' +
          encodeURIComponent(new Date(Date.now() + 1000).toISOString()) +
          '&purpose=integration-verification&resourceId=' +
          product.id,
      );
      assert.ok(audit.items.length);
      assert.doesNotMatch(JSON.stringify(audit), /verifier|encrypted_seed|csrf_secret|token_hash/);
      await t.test('capabilities checked before replay and current state', async () => {
        await login(['catalog.product.read']);
        assert.equal(
          (
            await request(
              'PUT',
              '/api/v1/admin/price-timelines/' + price.timelineId,
              priceInput,
              price.version!,
            )
          ).statusCode,
          403,
        );
        assert.equal(
          (await request('PATCH', ppath, { active: false }, product.version)).statusCode,
          403,
        );
        await login(['catalog.product.read', 'pricing.read', 'pricing.change']);
        assert.equal(
          (
            await request(
              'POST',
              '/api/v1/admin/inventory-accounts/' + account.id + '/adjustments',
              { onHandDelta: '1', reasonCode: 'correction', reason: 'Forbidden' },
              account.version,
            )
          ).statusCode,
          403,
        );
      });
      cookies.clear();
      for (const [k, v] of adminCookie) cookies.set(k, v);
      csrf = adminCsrf;
      const counts = await readTransaction(
        db,
        async (tx) =>
          (
            await sql<{
              n: string;
            }>`select count(*)::text n from outbox_event where aggregate_id=${product.id} and event_type='catalog.product.published.v1'`.execute(
              tx,
            )
          ).rows[0],
      );
      assert.equal(counts?.n, '0', 'Product activation emits no legacy publication event');
      await assert.rejects(
        sql`update inventory_movement set reason='tamper' where account_id=${account.id}`.execute(
          db,
        ),
        (e: unknown) => !!e && typeof e === 'object' && 'code' in e && e.code === '42501',
      );

      await t.test('homepage preview, schedule, history and rollback', async (homeTest) => {
        homeTest.after(resetHomepageFixture);
        const homePath = '/api/v1/admin/merchandising/home-template';
        const firstTitle = 'Scheduled homepage ' + suffix;
        const secondTitle = 'Changed homepage ' + suffix;
        const section = {
          sectionType: 'category_row' as const,
          displayStyle: 'circle_rail' as const,
          title: firstTitle,
          enabled: true,
          maxItems: 12,
          productCollectionId: null,
          bannerListId: null,
          bannerIds: [],
          landingIds: [],
          brandIds: [],
          categoryIds: [],
        };

        let home = await ok('HomeTemplateAdmin', 'GET', homePath);
        if (home.scheduledPublication) {
          home = await ok(
            'HomeTemplateAdmin',
            'POST',
            homePath + '/schedule/cancel',
            {
              scheduleId: home.scheduledPublication.id,
              reason: 'Integration fixture cleanup',
            },
            home.version,
          );
        }
        const homepageState = (
          await sql<{
            template_version: string;
            draft_state: string;
            scheduled_count: string;
          }>`select t.version::text template_version,r.state draft_state,
            (select count(*)::text from home_template_publication_schedule s
             where s.template_id=t.id and s.status='scheduled') scheduled_count
            from home_template t
            join home_template_revision r on r.id=t.draft_revision_id
            where t.code='homepage'`.execute(db)
        ).rows[0]!;
        assert.equal(homepageState.draft_state, 'draft');
        assert.equal(homepageState.scheduled_count, '0');
        assert.equal(homepageState.template_version, home.version);

        const overSectionLimitWrite = await request(
          'PUT',
          homePath,
          {
            sections: [{ ...section, maxItems: 25 }],
            reason: 'Integration homepage section budget',
          },
          home.version,
        );
        assert.equal(overSectionLimitWrite.statusCode, 200);
        home = overSectionLimitWrite.json<Schemas['HomeTemplateAdmin']>();
        assert.equal(
          (
            await request(
              'POST',
              homePath + '/publish',
              { reason: 'Must reject oversized homepage section' },
              home.version,
            )
          ).statusCode,
          409,
        );

        const overCompositionBudgetWrite = await request(
          'PUT',
          homePath,
          {
            sections: Array.from({ length: 5 }, (_, index) => ({
              ...section,
              title: firstTitle + ' budget ' + index,
              maxItems: 24,
            })),
            reason: 'Integration homepage composition budget',
          },
          home.version,
        );
        assert.equal(overCompositionBudgetWrite.statusCode, 200);
        home = overCompositionBudgetWrite.json<Schemas['HomeTemplateAdmin']>();
        assert.equal(
          (
            await request(
              'POST',
              homePath + '/publish',
              { reason: 'Must reject oversized homepage composition' },
              home.version,
            )
          ).statusCode,
          409,
        );

        const initialDraftWrite = await request(
          'PUT',
          homePath,
          { sections: [section], reason: 'Integration homepage draft' },
          home.version,
        );
        assert.equal(
          initialDraftWrite.statusCode,
          200,
          'Initial homepage draft write: ' + initialDraftWrite.body,
        );
        home = initialDraftWrite.json<Schemas['HomeTemplateAdmin']>();

        let preview = await ok('HomeTemplatePreview', 'GET', homePath + '/preview');
        assert.equal(preview.sections[0]?.title, firstTitle);
        assert.equal(preview.sections[0]?.displayStyle, 'circle_rail');

        const scheduledAt = new Date(Date.now() + 60_000).toISOString();
        home = await ok(
          'HomeTemplateAdmin',
          'POST',
          homePath + '/schedule',
          { publishAt: scheduledAt, reason: 'Integration scheduled publication' },
          home.version,
        );
        assert.ok(home.scheduledPublication);
        assert.equal(
          (
            await request(
              'PUT',
              homePath,
              { sections: [{ ...section, title: secondTitle }], reason: 'Must be locked' },
              home.version,
            )
          ).statusCode,
          409,
        );

        home = await ok(
          'HomeTemplateAdmin',
          'POST',
          homePath + '/schedule/cancel',
          {
            scheduleId: home.scheduledPublication.id,
            reason: 'Integration cancellation',
          },
          home.version,
        );
        assert.equal(home.scheduledPublication, null);

        home = await ok(
          'HomeTemplateAdmin',
          'POST',
          homePath + '/publish',
          { reason: 'Integration immediate publication' },
          home.version,
        );
        assert.equal(home.sections[0]?.displayStyle, 'circle_rail');
        const publishedRevisionNumber = home.publishedRevisionNumber;
        assert.ok(publishedRevisionNumber);

        const history = await ok('HomeTemplateRevisionPage', 'GET', homePath + '/history');
        assert.ok(
          history.items.some(
            (revision) =>
              revision.revisionNumber === publishedRevisionNumber && revision.isCurrentPublished,
          ),
        );

        home = await ok(
          'HomeTemplateAdmin',
          'PUT',
          homePath,
          {
            sections: [{ ...section, title: secondTitle }],
            reason: 'Integration changed draft',
          },
          home.version,
        );
        home = await ok(
          'HomeTemplateAdmin',
          'POST',
          homePath + '/rollback',
          {
            revisionNumber: publishedRevisionNumber,
            reason: 'Integration rollback to published revision',
          },
          home.version,
        );
        preview = await ok('HomeTemplatePreview', 'GET', homePath + '/preview');
        assert.equal(preview.sections[0]?.title, firstTitle);
        assert.equal(preview.sections[0]?.displayStyle, 'circle_rail');

        home = await ok(
          'HomeTemplateAdmin',
          'POST',
          homePath + '/schedule',
          {
            publishAt: new Date(Date.now() + 60_000).toISOString(),
            reason: 'Integration due publication',
          },
          home.version,
        );
        const scheduled = home.scheduledPublication!;
        await sql`update home_template_publication_schedule
          set publish_at=now()-interval '1 second' where id=${scheduled.id}`.execute(db);
        assert.equal(await processDueHomeTemplatePublications(db), 1);

        home = await ok('HomeTemplateAdmin', 'GET', homePath);
        assert.equal(home.scheduledPublication, null);
        assert.equal(home.publishedRevisionNumber, scheduled.revisionNumber);
      });

      await disableStaff(db, principal, 'Test operational revocation');
      assert.equal(
        (await request('PATCH', ppath, { active: false }, product.version)).statusCode,
        401,
      );
      const expired = await login(['catalog.product.read']);
      await sql`update identity_session set issued_at=now()-interval '1 hour',proof_verified_at=now()-interval '1 hour',idle_expires_at=now()-interval '1 second' where principal_id=${expired}`.execute(
        db,
      );
      assert.equal((await request('GET', '/api/v1/admin/products')).statusCode, 401, 'Idle expiry');
      await login(['catalog.product.read']);
      const staleCookies = new Map(cookies);
      assert.equal((await request('POST', '/api/v1/admin/identity/logout', {})).statusCode, 200);
      cookies.clear();
      for (const [k, v] of staleCookies) cookies.set(k, v);
      assert.equal(
        (await request('GET', '/api/v1/admin/products')).statusCode,
        401,
        'Logout revokes copied session',
      );
    } finally {
      await worker.close();
      await boss.stop({ timeout: 3000 });
      media.close();
      await service.close();
      await telemetry.shutdown();
      await database.close();
    }
  },
);
