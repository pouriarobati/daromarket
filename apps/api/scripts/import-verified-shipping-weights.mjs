import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import pg from 'pg';

function parseCsv(source) {
  const rows = [];
  let row = [],
    field = '',
    quoted = false,
    finished = false;
  const text = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') {
      if (field) throw new Error('Invalid CSV quoting');
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      field = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
      finished = true;
    } else {
      field += char;
      finished = false;
    }
  }
  if (quoted) throw new Error('Unclosed CSV quote');
  if (!finished || row.length || field) {
    row.push(field);
    if (row.some(Boolean)) rows.push(row);
  }
  if (!rows.length) throw new Error('CSV is empty');
  const headers = rows.shift();
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate CSV header');
  for (const h of ['sku_id', 'verified_weight_g', 'evidence_source'])
    if (!headers.includes(h)) throw new Error('Missing column ' + h);
  return rows.map((values, i) => {
    if (values.length !== headers.length)
      throw new Error('Wrong CSV column count at row ' + (i + 2));
    return Object.fromEntries(headers.map((h, j) => [h, values[j]?.trim() ?? '']));
  });
}

const args = process.argv.slice(2);
if (
  !args.length ||
  args.some((a) => !['--apply', '--allow-remote'].includes(a) && a.startsWith('--'))
)
  throw new Error('Usage: node import-verified-shipping-weights.mjs <file.csv> [--apply]');
const file = args.find((a) => !a.startsWith('--'));
const apply = args.includes('--apply');
if (!file) throw new Error('Provide CSV path');
const rows = parseCsv(await readFile(resolve(file), 'utf8'));
if (!rows.length) throw new Error('No verified rows');
const seen = new Set();
for (const [i, row] of rows.entries()) {
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(row.sku_id))
    throw new Error('Invalid sku_id at row ' + (i + 2));
  const g = Number(row.verified_weight_g);
  if (
    !/^(?:[1-9]\d{0,5})(?:\.\d{1,3})?$/.test(row.verified_weight_g) ||
    !Number.isFinite(g) ||
    g > 30000
  )
    throw new Error('Invalid weight in grams at row ' + (i + 2));
  if (row.evidence_source.length < 8 || row.evidence_source.length > 500)
    throw new Error('A verifiable evidence_source is required at row ' + (i + 2));
  if (seen.has(row.sku_id)) throw new Error('Duplicate SKU in CSV');
  seen.add(row.sku_id);
}
const url = new URL(process.env.DARO_DB_URL ?? 'postgres://invalid');
if (apply && !args.includes('--allow-remote') && !['localhost', '127.0.0.1'].includes(url.hostname))
  throw new Error('Remote writes require an explicit --allow-remote');
const client = new pg.Client({ connectionString: process.env.DARO_DB_URL });
const batchId = randomUUID();
try {
  await client.connect();
  await client.query('BEGIN');
  let updated = 0,
    skipped = 0;
  for (const row of rows) {
    const current = (
      await client.query('select weight_g::text from sku where id=$1 for update', [row.sku_id])
    ).rows[0];
    if (!current) throw new Error('Unknown SKU ' + row.sku_id);
    if (current.weight_g !== null) {
      skipped++;
      continue;
    }
    if (apply) {
      const result = await client.query(
        'update sku set weight_g=$2,updated_at=now() where id=$1 and weight_g is null',
        [row.sku_id, row.verified_weight_g],
      );
      if (result.rowCount !== 1) throw new Error('Concurrent SKU modification');
      await client.query(
        'insert into shipping_weight_verification(id,sku_id,previous_weight_g,verified_weight_g,evidence_source,batch_id) values($1,$2,$3,$4,$5,$6)',
        [randomUUID(), row.sku_id, null, row.verified_weight_g, row.evidence_source, batchId],
      );
    }
    updated++;
  }
  if (apply) await client.query('COMMIT');
  else await client.query('ROLLBACK');
  console.log(
    JSON.stringify({
      mode: apply ? 'applied' : 'dry-run',
      candidateCount: rows.length,
      eligible: updated,
      alreadyWeighted: skipped,
      batchId: apply ? batchId : null,
    }),
  );
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end().catch(() => {});
}
