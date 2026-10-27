/**
 * Upload 25 generated, transparent Daromarket category and subcategory photos via LOCAL Admin APIs.
 *
 * Usage:
 *   node scripts/media/sync-local-category-photo-artwork.mjs --assets assets/taxonomy-v2 --auth-config ../project/.local/local-admin.json --state-file ../project/.local/taxonomy-v2/upload-state.json --apply
 *
 * Safety: always targets localhost only; preserves previous image assets for rollback.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const argv = process.argv.slice(2);
const getOption = (name) => {
  const index = argv.indexOf(name);
  return index < 0 ? null : argv[index + 1];
};
const assets = getOption('--assets');
const authFile = getOption('--auth-config');
const apply = argv.includes('--apply');
if (!assets || !authFile) throw new Error('Required: --assets and --auth-config');
const assetDir = path.resolve(assets);
const base = 'http://localhost:4173';
const categories = [
  { id: 'fdc6543e-634c-4b40-b105-193c59fa7b2a', file: 'bodybuilding.webp' },
  { id: '4eec7dbf-5858-4502-ae4a-6acd63644f39', file: 'hygiene.webp' },
  { id: '216c52fa-9bfd-4bc8-bda8-eba26a1d6e05', file: 'beauty.webp' },
  { id: 'f50e9430-0e46-477e-94cb-87bba22c818d', file: 'mother-baby.webp' },
  { id: '975aec5f-3feb-4c48-84d6-d63fb273dfd8', file: 'medical-equipment.webp' },
  { id: '4c0b415a-b9b8-4c8a-ac7b-6ca81f0bd75a', file: 'supplements.webp' },
  { id: '3355a08c-a474-4f3b-9765-ad3f41806cf0', file: 'sport-supplements.webp' },
  { id: '01e75c37-7176-4f0d-bf4f-f1354c4813f4', file: 'sexual-wellness.webp' },
  { id: '73dae99e-eab7-4d54-a444-c3442cf8c750', file: 'skin-hair-care.webp' },
  { id: '9242852f-14c0-4b8b-a9d4-0de09a6c9491', file: 'hair-care.webp' },
  { id: '55b0a031-bc55-47d4-9659-b66ddc4418a2', file: 'general-supplements.webp' },
  { id: 'f852b02f-cc11-4cfe-8bbe-700c8b4cba8c', file: 'womens-supplements.webp' },
  { id: 'eb877bdc-5109-46d9-b021-559cdb335b3a', file: 'mens-supplements.webp' },
  { id: '34866925-05ea-4f3c-859f-234b0ed26211', file: 'elderly-supplements.webp' },
  { id: 'b737f618-a709-4235-8aa5-dcba2ba123cf', file: 'childrens-supplements.webp' },
  { id: 'a3f4c477-e6f7-4a63-a9a0-fff2ad322dc2', file: 'dietary-supplements.webp' },
  { id: 'e1dff095-4bea-49f2-960e-4e5c2d8ae28c', file: 'amino-acids.webp' },
  { id: 'c76d3677-a4db-459d-8f71-9f530c7f1a22', file: 'sport-weight-loss.webp' },
  { id: 'a0f7bc9d-89e4-4647-a1d5-10746a334027', file: 'protein.webp' },
  { id: '8782f4e0-cb12-4c6b-b28a-a234f872cace', file: 'creatine.webp' },
  { id: '3ae1b725-fbe1-4566-b377-adfd1c7510dc', file: 'weight-gain.webp' },
  { id: 'e5637d9b-c111-496a-bbe2-0b6b12e1a159', file: 'whey-protein.webp' },
  { id: 'a0f978c0-019f-40c4-8785-490b7a68f311', file: 'gainer.webp' },
  { id: '86462c9f-2174-45fc-9614-47d915a2ceb6', file: 'l-carnitine.webp' },
  { id: '44a16671-5d57-4b27-a27c-3e5166c5b9d6', file: 'bcaa.webp' },
];
const cookies = new Map();
let csrf = '';
async function request(route, { method = 'GET', json, body, type, version, mutation = false } = {}) {
  const headers = { Accept: 'application/json', Origin: base };
  if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => k + '=' + v).join('; ');
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  if (type) headers['Content-Type'] = type;
  if (mutation) {
    headers['X-CSRF-Token'] = csrf;
    headers['Idempotency-Key'] = 'category-photo-' + randomUUID();
  }
  if (version !== undefined) headers['If-Match'] = '"v' + version + '"';
  const response = await fetch(base + route, {
    method,
    headers,
    body: json === undefined ? body : JSON.stringify(json),
  });
  for (const value of response.headers.getSetCookie?.() ?? []) {
    const pair = value.split(';', 1)[0];
    const split = pair.indexOf('=');
    if (split > 0) cookies.set(pair.slice(0, split), pair.slice(split + 1));
  }
  const responseText = await response.text();
  let data;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = { raw: responseText.slice(0, 100) };
  }
  if (!response.ok) throw new Error(method + ' ' + route + ' HTTP ' + response.status + ' ' + (data?.code || 'unknown'));
  return data;
}
async function signIn() {
  const auth = JSON.parse(await fs.readFile(path.resolve(authFile), 'utf8'));
  csrf = (await request('/api/v1/admin/identity/csrf')).csrfToken;
  const challenge = await request('/api/v1/admin/identity/challenges', {
    method: 'POST',
    mutation: true,
    json: { identifier: auth.identifier, password: auth.password },
  });
  await request('/api/v1/admin/identity/challenge-verifications', {
    method: 'POST', mutation: true, json: { challengeId: challenge.challengeId },
  });
  csrf = (await request('/api/v1/admin/identity/csrf')).csrfToken;
}
async function waitReady(assetId) {
  for (let attempt = 0; attempt < 90; attempt++) {
    const media = await request('/api/v1/admin/media/' + assetId);
    if (media.state === 'ready') return media;
    if (media.state === 'failed' || media.state === 'retired')
      throw new Error('Media ' + assetId + ' is ' + media.state);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('Media processing timed out: ' + assetId);
}
const inputs = [];
for (const category of categories) {
  const bytes = await fs.readFile(path.join(assetDir, category.file));
  if (bytes.length < 5000 || bytes.length > 2000000) throw new Error('Unexpected image size ' + category.file);
  inputs.push({ ...category, bytes });
}
await signIn();
const catalog = await request('/api/v1/admin/categories?limit=100');
const active = catalog.items.filter((item) => item.status === 'active');
const roots = active.filter((item) => !item.parentId);
if (
  roots.length !== 7 ||
  active.length !== 25 ||
  categories.length !== 25 ||
  categories.some((category) => !active.some((item) => item.id === category.id))
) throw new Error('Local taxonomy changed; expected seven roots and 18 known active subcategories.');
console.log('Preflight PASS: seven roots, 18 subcategories, 25 local transparent images.');
if (!apply) {
  console.log('Read-only mode. Pass --apply to upload and patch local categories.');
  process.exit(0);
}
const stateFile = path.resolve(getOption('--state-file') ?? path.join(assetDir, 'upload-state.json'));
let state = {};
try {
  state = JSON.parse(await fs.readFile(stateFile, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
for (const entry of inputs) {
  let assetId = state[entry.id];
  if (!assetId) {
    const intent = await request('/api/v1/admin/media/upload-intents', {
      method: 'POST', mutation: true,
      json: { filename: entry.file, contentType: 'image/webp', sizeBytes: entry.bytes.length },
    });
    const receipt = await request('/api/v1/admin/media/' + intent.assetId + '/source', {
      method: 'PUT', mutation: true, type: 'image/webp', body: entry.bytes,
    });
    await request('/api/v1/admin/media/' + intent.assetId + '/finalize', {
      method: 'POST', mutation: true,
      json: { uploadIntentId: intent.uploadIntentId, sourceVersion: receipt.sourceVersion, sha256: receipt.sha256 },
    });
    assetId = intent.assetId;
    await waitReady(assetId);
    state[entry.id] = assetId;
    await fs.writeFile(stateFile, JSON.stringify(state, null, 2) + '\n');
  } else {
    await waitReady(assetId);
  }
  const current = await request('/api/v1/admin/categories/' + entry.id);
  if (current.mediaAssetId !== assetId) {
    await request('/api/v1/admin/categories/' + entry.id, {
      method: 'PATCH', mutation: true, version: current.version, json: { mediaAssetId: assetId },
    });
  }
  console.log('OK ' + entry.file + ' -> ' + entry.id + ' -> ' + assetId);
}
console.log('DONE: seven main categories and 18 subcategories updated through local Admin APIs.');
