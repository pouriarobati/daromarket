import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import os from 'node:os';
import { buildDeltaReport, compareMaps, compareMaterial } from './woocommerce-cutover-delta.mjs';

const kinds = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
function digest(t) {
  return createHash('sha256').update(t).digest('hex');
}
async function snapshot(root, name, at, values) {
  const dir = join(root, name);
  await mkdir(dir);
  const manifest = {
    schemaVersion: 2,
    sourceKind: 'legacy_woocommerce',
    sourceOrigin: 'https://daromarket.com',
    mode: 'read_only_snapshot',
    capturedAt: at,
    completedAt: at,
    include: kinds,
    files: {},
    reconciliation: { counts: {} },
  };
  for (const kind of kinds) {
    const rows = values[kind] || [];
    const text = rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
    await writeFile(join(dir, kind + '.jsonl'), text);
    manifest.files[kind] = {
      file: kind + '.jsonl',
      count: rows.length,
      bytes: Buffer.byteLength(text),
      sha256: digest(text),
    };
    manifest.reconciliation.counts[kind] = rows.length;
  }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}
test('cutover delta compares both verified complete snapshots without leaking PII', async () => {
  const temp = await mkdtemp(join(os.tmpdir(), 'daro-cutover-'));
  try {
    const first = {
      products: [
        { id: 4, price: '100', stock_quantity: 5, stock_status: 'instock', status: 'publish' },
      ],
      orders: [{ id: 20, status: 'processing', date_paid: null }],
      customers: [{ id: 10, email: 'private@example.test', billing: { phone: '09121234567' } }],
      variations: [{ id: 40, parent_id: 4 }],
      categories: [{ id: 1, parent: 0 }],
      reviews: [{ id: 5, product_id: 4 }],
    };
    const next = structuredClone(first);
    next.products[0].price = '110';
    next.products[0].stock_quantity = 3;
    next.products.push({ id: 6, price: '900', stock_quantity: 1, status: 'publish' });
    next.orders[0].status = 'pws-shipping';
    next.orders[0].date_paid = '2026-10-10T03:00:00';
    next.customers[0].billing.phone = '09129999999';
    const baseline = await snapshot(temp, 'old', '2026-10-09T00:00:00.000Z', first);
    const newer = await snapshot(temp, 'new', '2026-10-10T00:00:00.000Z', next);
    const result = await buildDeltaReport(baseline, newer);
    assert.equal(result.delta.products.added, 1);
    assert.equal(result.delta.products.updated, 1);
    assert.equal(result.delta.products.priceChanged, 1);
    assert.equal(result.delta.products.inventoryChanged, 1);
    assert.equal(result.delta.orders.orderStatusChanged, 1);
    assert.equal(result.delta.orders.paidTimestampChanged, 1);
    assert.equal(result.delta.customers.updated, 1);
    assert.equal(result.productionApplyAuthorized, false);
    assert.equal(result.writeFreezeVerified, false);
    assert.ok(!JSON.stringify(result).includes('09129999999'));
    assert.ok(!JSON.stringify(result).includes('private@example.test'));
    await assert.rejects(() => buildDeltaReport(newer, baseline), /cutoff/);
    await writeFile(join(newer, 'customers.jsonl.partial'), 'partial');
    await assert.rejects(() => buildDeltaReport(baseline, newer), /partial/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
test('delta flags missing identities and omits remote secrets', () => {
  const before = new Map([[1, { hash: 'x', status: 'processing', paid: false }]]);
  const after = new Map([[2, { hash: 'y', status: 'completed', paid: true }]]);
  const delta = compareMaps('orders', before, after);
  assert.equal(delta.added, 1);
  assert.equal(delta.missing, 1);
  assert.equal(delta.unchanged, 0);
  const clean = compareMaterial('orders', {
    id: 4,
    status: 'completed',
    order_key: 'secret',
    payment_url: 'sensitive',
    customer_ip_address: 'private',
    customer_user_agent: 'private',
    currency: 'IRT',
  });
  assert.equal(clean.currency, 'IRT');
  assert.ok(!('order_key' in clean));
  assert.ok(!('customer_ip_address' in clean));
});
