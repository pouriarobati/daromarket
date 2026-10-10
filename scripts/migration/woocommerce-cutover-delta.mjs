import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyWooCommerceSnapshot } from './woocommerce-verify-snapshot.mjs';

const KINDS = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
function arg(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}
function fingerprint(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export function compareMaterial(kind, row) {
  if (kind === 'products' || kind === 'variations')
    return {
      id: row.id,
      parent_id: row.parent_id,
      type: row.type,
      name: row.name,
      slug: row.slug,
      status: row.status,
      sku: row.sku,
      stock_status: row.stock_status,
      manage_stock: row.manage_stock,
      stock_quantity: row.stock_quantity,
      backorders: row.backorders,
      regular_price: row.regular_price,
      sale_price: row.sale_price,
      price: row.price,
      purchasable: row.purchasable,
      attributes: row.attributes,
      categories: row.categories,
      images: row.images,
      image: row.image,
      weight: row.weight,
      dimensions: row.dimensions,
    };
  if (kind === 'orders') {
    const { _links, payment_url, customer_ip_address, customer_user_agent, order_key, ...safe } =
      row;
    return safe;
  }
  if (kind === 'customers') {
    return {
      id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      role: row.role,
      billing: row.billing,
      shipping: row.shipping,
      meta_data: row.meta_data,
    };
  }
  if (kind === 'reviews') {
    const { _links, ...rest } = row;
    return rest;
  }
  if (kind === 'categories') {
    const { _links, ...rest } = row;
    return rest;
  }
  return row;
}
async function loadEvidence(snapshot, kind) {
  const map = new Map();
  const input = createInterface({
    input: createReadStream(resolve(snapshot, kind + '.jsonl'), { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of input) {
    if (!line) continue;
    const raw = JSON.parse(line);
    const id = Number(raw.id);
    if (map.has(id)) throw new Error('Duplicate source identity for ' + kind);
    const material = compareMaterial(kind, raw);
    map.set(id, {
      hash: fingerprint(material),
      ...(kind === 'orders'
        ? { status: String(raw.status ?? ''), paid: Boolean(raw.date_paid || raw.date_paid_gmt) }
        : {}),
      ...(kind === 'products'
        ? {
            price: String(raw.price ?? ''),
            stock: String(raw.stock_quantity ?? ''),
            stock_status: String(raw.stock_status ?? ''),
            status: String(raw.status ?? ''),
          }
        : {}),
    });
  }
  return map;
}
export function compareMaps(kind, baseline, final) {
  const summary = { added: 0, updated: 0, missing: 0, unchanged: 0 };
  const statusTransitions = new Map();
  const updateReasons = {
    price: 0,
    stock: 0,
    publication: 0,
    orderStatus: 0,
    orderPaidTimestamp: 0,
  };
  for (const [id, newRow] of final) {
    const old = baseline.get(id);
    if (!old) {
      summary.added++;
      continue;
    }
    if (old.hash === newRow.hash) {
      summary.unchanged++;
      continue;
    }
    summary.updated++;
    if (kind === 'products') {
      if (old.price !== newRow.price) updateReasons.price++;
      if (old.stock !== newRow.stock || old.stock_status !== newRow.stock_status)
        updateReasons.stock++;
      if (old.status !== newRow.status) updateReasons.publication++;
    }
    if (kind === 'orders') {
      if (old.status !== newRow.status) {
        updateReasons.orderStatus++;
        const transition = old.status + ' -> ' + newRow.status;
        statusTransitions.set(transition, (statusTransitions.get(transition) || 0) + 1);
      }
      if (old.paid !== newRow.paid) updateReasons.orderPaidTimestamp++;
    }
  }
  for (const id of baseline.keys()) if (!final.has(id)) summary.missing++;
  return {
    ...summary,
    ...(kind === 'orders'
      ? {
          sourceStatusTransitions: Object.fromEntries(
            [...statusTransitions].sort(([a], [b]) => a.localeCompare(b)),
          ),
          orderStatusChanged: updateReasons.orderStatus,
          paidTimestampChanged: updateReasons.orderPaidTimestamp,
        }
      : {}),
    ...(kind === 'products'
      ? {
          priceChanged: updateReasons.price,
          inventoryChanged: updateReasons.stock,
          publicationChanged: updateReasons.publication,
        }
      : {}),
  };
}
export async function buildDeltaReport(baselinePath, finalPath) {
  const baseline = await verifyWooCommerceSnapshot(baselinePath);
  const final = await verifyWooCommerceSnapshot(finalPath);
  if (
    baseline.sourceOrigin !== final.sourceOrigin ||
    baseline.sourceOrigin !== 'https://daromarket.com'
  )
    throw new Error('WooCommerce source origin changed');
  if (!(Date.parse(final.capturedAt) > Date.parse(baseline.capturedAt)))
    throw new Error('Final snapshot cutoff must follow baseline cutoff');
  if (KINDS.some((x) => !baseline.files[x] || !final.files[x]))
    throw new Error('Both snapshots must contain all six verified resources');
  const delta = {};
  for (const kind of KINDS) {
    const before = await loadEvidence(baselinePath, kind);
    const after = await loadEvidence(finalPath, kind);
    delta[kind] = compareMaps(kind, before, after);
  }
  return {
    mode: 'cutover_delta_review_only',
    sourceOrigin: baseline.sourceOrigin,
    baselineCapturedAt: baseline.capturedAt,
    finalCapturedAt: final.capturedAt,
    baselineCounts: Object.fromEntries(KINDS.map((k) => [k, baseline.files[k].count])),
    finalCounts: Object.fromEntries(KINDS.map((k) => [k, final.files[k].count])),
    delta,
    writeFreezeVerified: false,
    pspReconciled: false,
    activeShipmentsReconciled: false,
    inventoryReconciled: false,
    productionApplyAuthorized: false,
  };
}
async function run() {
  const baseline = arg('--baseline'),
    final = arg('--final');
  if (!baseline || !final) throw new Error('--baseline and --final are required');
  const report = await buildDeltaReport(baseline, final);
  const output = arg('--report');
  if (output) {
    await mkdir(dirname(resolve(output)), { recursive: true });
    await writeFile(resolve(output), JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((e) => {
    process.stderr.write(String(e?.message ?? e) + '\n');
    process.exitCode = 1;
  });
