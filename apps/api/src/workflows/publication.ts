import { now, type Actor, type TransactionContext } from '../foundation/transaction.js';
import { appendEvent, type Schemas } from '../foundation/records.js';
import { DomainError } from '../foundation/domain-error.js';
import {
  getProduct,
  lockProduct,
  skuList,
  transitionProduct,
} from '../modules/catalog/application.js';
import { usages } from '../modules/catalog/media.js';
import { currentPrice } from '../modules/pricing/application.js';
import { lockPrices } from '../modules/pricing/application.js';
import { skus } from '../modules/catalog/reads.js';
import { categoryFacts, getBrand, structureVersion } from '../modules/taxonomy/application.js';
import { ownerRoute, lockNamespaces } from '../modules/seo/application.js';
import { discoveryBarrier, projectProduct } from '../modules/search/application.js';
export async function lockDiscovery(tx: TransactionContext): Promise<void> {
  await discoveryBarrier(tx);
  await lockNamespaces(tx);
  await structureVersion(tx, true);
}
export async function readiness(
  tx: TransactionContext,
  id: string,
  mediaOrigin: string,
): Promise<Schemas['Readiness']> {
  const product = await getProduct(tx, id);
  const skus = (await skuList(tx, id)).items;
  const categories = await categoryFacts(tx, product.categoryIds);
  const route = await ownerRoute(tx, 'product', id);
  const blockingIssues: Schemas['Readiness']['blockingIssues'] = [];
  const add = (code: string, path: string, owner: string, message: string) =>
    blockingIssues.push({ code, path, owner, message });
  if (product.status === 'archived')
    add('product.archived', '/status', 'catalog', 'Archived products cannot be published.');
  if (!product.title.trim())
    add('product.title_missing', '/title', 'catalog', 'A title is required.');
  if (!route || route.status !== 'active')
    add('route.missing', '/route', 'seo', 'A unique Product route is required.');
  if (!categories.length)
    add('category.required', '/categoryIds', 'taxonomy', 'Assign an active category.');
  else if (
    !product.primaryCategoryId ||
    !categories.some((c) => c.id === product.primaryCategoryId && c.status === 'active') ||
    categories.some((c) => c.status !== 'active')
  )
    add(
      'category.reference_invalid',
      '/categoryIds',
      'taxonomy',
      'Category and primary membership must be active.',
    );
  const enabled = skus.filter((s) => s.status === 'enabled');
  if (!enabled.length) add('sku.active_required', '/skus', 'catalog', 'Enable at least one SKU.');
  const prices = await Promise.all(enabled.map((s) => currentPrice(tx, s.id)));
  if (!prices.some((p) => p.state === 'priced'))
    add('price.required', '/skus', 'pricing', 'An enabled SKU needs a current positive price.');
  const media = (await usages(tx, id, mediaOrigin)).items;
  if (!media.some((m) => m.isPrimary))
    add('media.primary_required', '/media', 'media', 'Select a ready primary Product image.');
  const evaluatedAt = await now(tx);
  const warnings: Schemas['Readiness']['warnings'] = [
    {
      code: 'tax.not_calculated',
      path: '/taxStatus',
      owner: 'tax',
      message: 'Final payable tax has not been calculated.',
    },
  ];
  if (product.saleEligibilityStatus !== 'approved')
    warnings.push({
      code: 'sale.not_approved',
      path: '/saleEligibilityStatus',
      owner: 'catalog',
      message: 'Informational publication is allowed; sale is not approved.',
    });
  return {
    productId: id,
    version: product.version,
    policyVersion: 'product-publish-v1',
    evaluatedAt,
    ready: blockingIssues.length === 0,
    blockingIssues,
    warnings,
  };
}
export async function refreshProduct(tx: TransactionContext, id: string): Promise<void> {
  const product = await getProduct(tx, id);
  const route = await ownerRoute(tx, 'product', id);
  if (!route) return;
  const skus = (await skuList(tx, id)).items;
  const categories = await categoryFacts(tx, product.categoryIds);
  const brand = product.brandId ? await getBrand(tx, product.brandId) : null;
  await projectProduct(tx, {
    id,
    version: product.version,
    title: product.title,
    routeId: route.id,
    visible: product.status === 'published',
    terms: [
      product.title,
      brand?.name ?? '',
      ...categories.map((c) => c.name),
      ...skus.filter((s) => s.status === 'enabled').map((s) => s.code),
    ].join(' '),
    sourceVersions: {
      product: product.version,
      route: route.version,
      skus: skus.map((s) => ({ id: s.id, version: s.version })),
      categories: categories.map((c) => ({
        id: c.id,
        version: c.version,
        structureVersion: c.structureVersion,
      })),
      brand: brand ? { id: brand.id, version: brand.version } : null,
    },
  });
}
export async function publicProductChanged(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  mediaOrigin: string,
  fields: string[],
  validate = true,
): Promise<void> {
  const product = await getProduct(tx, id);
  if (product.status !== 'published') return;
  if (validate) {
    const check = await readiness(tx, id, mediaOrigin);
    if (!check.ready) throw new DomainError('PublishNotReady', { readiness: check });
  }
  await refreshProduct(tx, id);
  await appendEvent(tx, actor, 'catalog.product.updated.v1', 'Product', id, product.version, {
    productId: id,
    productVersion: product.version,
    changedFieldCodes: fields,
  });
}
export async function publish(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['PublishRequest'],
  mediaOrigin: string,
): Promise<Schemas['ProductAdmin']> {
  await lockProduct(tx, id);
  // Lock the same owner rows used by current price/asset mutations before evaluating readiness.
  await lockPrices(
    tx,
    (await skus(tx, [id], true)).map((s) => s.id),
  );
  const check = await readiness(tx, id, mediaOrigin);
  if (!check.ready) throw new DomainError('PublishNotReady', { readiness: check });
  const product = await transitionProduct(tx, actor, id, expected, 'published', input.reason);
  await refreshProduct(tx, id);
  const route = (await ownerRoute(tx, 'product', id))!;
  await appendEvent(tx, actor, 'catalog.product.published.v1', 'Product', id, product.version, {
    productId: id,
    productVersion: product.version,
    policyVersion: input.policyVersion,
    routeId: route.id,
  });
  return product;
}
