import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

async function sha256File(path) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest('hex') };
}

async function inspectJsonLines(path, kind) {
  const input = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  let count = 0;
  let lastId = 0;
  let lastParentId = 0;
  const seenIds = kind === 'variations' ? new Set() : null;
  for await (const line of lines) {
    if (!line) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error('Invalid JSONL at ' + path + ' line ' + (count + 1) + '.');
    }
    const id = Number(row?.id);
    if (!Number.isSafeInteger(id) || id <= 0)
      throw new Error('Invalid resource id at ' + path + ' line ' + (count + 1) + '.');

    if (kind === 'variations') {
      const parentId = Number(row?.parent_id);
      if (!Number.isSafeInteger(parentId) || parentId <= 0)
        throw new Error('Invalid Variation parent id at ' + path + ' line ' + (count + 1) + '.');
      if (parentId < lastParentId)
        throw new Error(
          'Variation parent ids are not ordered at ' + path + ' parent ' + parentId + '.',
        );
      if (parentId === lastParentId && id <= lastId)
        throw new Error(
          'Variation ids are not strictly increasing within parent at ' + path + ' id ' + id + '.',
        );
      if (seenIds.has(id)) throw new Error('Duplicate Variation id at ' + path + ' id ' + id + '.');
      seenIds.add(id);
      if (parentId !== lastParentId) lastId = 0;
      lastParentId = parentId;
      lastId = id;
    } else {
      if (id <= lastId)
        throw new Error('Resource ids are not strictly increasing at ' + path + ' id ' + id + '.');
      lastId = id;
    }
    count += 1;
  }
  return { count, lastId };
}

export async function verifyWooCommerceSnapshot(snapshotDirectory) {
  const directory = resolve(snapshotDirectory);
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const partials = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.partial'));
  if (partials.length)
    throw new Error(
      'Snapshot contains incomplete partial files: ' + partials.map((x) => x.name).join(', '),
    );

  const manifestPath = resolve(directory, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  if (manifest.schemaVersion !== 2) throw new Error('Unsupported WooCommerce snapshot schema.');
  if (manifest.sourceKind !== 'legacy_woocommerce')
    throw new Error('Unexpected snapshot sourceKind.');
  if (manifest.mode !== 'read_only_snapshot') throw new Error('Unexpected snapshot mode.');
  if (!Array.isArray(manifest.include) || !manifest.include.length)
    throw new Error('Snapshot include list is missing.');

  const files = manifest.files ?? {};
  const results = {};
  for (const kind of manifest.include) {
    const expected = files[kind];
    if (!expected || typeof expected.file !== 'string')
      throw new Error('Manifest is missing file metadata for ' + kind + '.');

    const path = resolve(directory, expected.file);
    const stat = await fs.stat(path);
    if (!stat.isFile()) throw new Error('Snapshot resource is not a file: ' + expected.file);

    const [hash, rows] = await Promise.all([sha256File(path), inspectJsonLines(path, kind)]);
    if (hash.bytes !== Number(expected.bytes)) throw new Error(kind + ' byte count mismatch.');
    if (hash.sha256 !== expected.sha256) throw new Error(kind + ' SHA-256 mismatch.');
    if (rows.count !== Number(expected.count)) throw new Error(kind + ' row count mismatch.');

    results[kind] = {
      count: rows.count,
      bytes: hash.bytes,
      sha256: hash.sha256,
      lastId: rows.lastId,
    };
  }

  const declaredCounts = manifest.reconciliation?.counts ?? {};
  for (const [kind, result] of Object.entries(results)) {
    if (Number(declaredCounts[kind]) !== result.count)
      throw new Error(kind + ' reconciliation count mismatch.');
  }

  return {
    ok: true,
    snapshotDirectory: directory,
    sourceOrigin: manifest.sourceOrigin,
    capturedAt: manifest.capturedAt,
    completedAt: manifest.completedAt,
    files: results,
    orderStatuses: manifest.reconciliation?.distributions?.orderStatuses ?? {},
    referenceIssues: Object.fromEntries(
      Object.entries(manifest.reconciliation?.references ?? {}).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.length : null,
      ]),
    ),
  };
}

export async function run() {
  const snapshot = arg('--snapshot');
  if (!snapshot) throw new Error('--snapshot is required.');
  const report = await verifyWooCommerceSnapshot(snapshot);
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
    process.exitCode = 1;
  });
}
