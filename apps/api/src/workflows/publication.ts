import { type Actor, type TransactionContext } from '../foundation/transaction.js';
import { appendEvent } from '../foundation/records.js';
import { getProduct, skuList } from '../modules/catalog/application.js';
import { categoryFacts, getBrand, structureVersion } from '../modules/taxonomy/application.js';
import { ownerRoute, lockNamespaces } from '../modules/seo/application.js';
import { discoveryBarrier, projectProduct } from '../modules/search/application.js';
export async function lockDiscovery(tx: TransactionContext): Promise<void> {
  await discoveryBarrier(tx);
  await lockNamespaces(tx);
  await structureVersion(tx, true);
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
    visible: product.active,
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
  void mediaOrigin;
  void validate;
  await refreshProduct(tx, id);
  await appendEvent(tx, actor, 'catalog.product.updated.v1', 'Product', id, product.version, {
    productId: id,
    productVersion: product.version,
    changedFieldCodes: fields,
  });
}
