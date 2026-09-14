import { writeTransaction, type Database } from '../foundation/transaction.js';
import { provisionIdentityReferences } from '../modules/identity/provision.js';
import { provisionPricing } from '../modules/pricing/application.js';
import { provisionLocation } from '../modules/inventory/application.js';
import { provisionTaxonomy } from '../modules/taxonomy/application.js';
import { provisionNamespace } from '../modules/seo/application.js';
import { provisionSearch } from '../modules/search/application.js';
export async function provisionReferences(db: Database, publicOrigin: string): Promise<void> {
  await writeTransaction(db, async (tx) => {
    await provisionIdentityReferences(tx);
    await provisionPricing(tx);
    await provisionLocation(tx);
    await provisionTaxonomy(tx);
    await provisionNamespace(tx, publicOrigin);
    await provisionSearch(tx);
  });
}
