/**
 * Upload regenerated taxonomy artwork through LOCAL Daromarket Admin media APIs.
 * Keeps uploaded-asset state so interrupted runs can safely resume.
 *
 * Usage:
 *   node scripts/media/sync-local-taxonomy-artwork.mjs \
 *     --assets .local/taxonomy-art --auth-config ../project/.local/local-admin.json
 *   ... --apply
 *
 * NEVER connects to a non-loopback Admin API. Existing catalog/product media,
 * real service credentials, and production daromarket.com are not modified.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const option = (key) => args[args.indexOf(key) + 1];
const assetDir = args.includes('--assets') ? path.resolve(option('--assets')) : null;
const authConfig = args.includes('--auth-config') ? path.resolve(option('--auth-config')) : null;
const apply = args.includes('--apply');
if (!assetDir || !authConfig)
  throw new Error('Required: --assets directory and --auth-config file');
const base = 'http://localhost:4173';
const cookies = new Map();
let csrf = '';

const goalLandingId = '4feb0fa6-4d63-435b-83ce-7f3f8833b391';
const goalSources = [
  ['مکمل های عمومی', 'icons8-family-100.png'],
  ['مکمل های بانوان', 'icons8-collaborator-female-100.png'],
  ['مکمل های آقایان', 'icons8-administrator-male-100.png'],
  ['مکمل های کودکان', 'icons8-pram-1001.png'],
  ['مکمل های سالمندان', 'icons8-elderly-person-100.png'],
  ['مکمل های ورزشی', 'icons8-basketball-player-100.png'],
];

async function request(
  route,
  { method = 'GET', json, body, contentType, version, mutate = false } = {},
) {
  const headers = { Accept: 'application/json', Origin: base };
  if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  if (contentType) headers['Content-Type'] = contentType;
  if (mutate) {
    headers['X-CSRF-Token'] = csrf;
    headers['Idempotency-Key'] = `tax-art-${randomUUID()}`;
  }
  if (version) headers['If-Match'] = `"v${version}"`;
  const response = await fetch(base + route, {
    method,
    headers,
    body: json === undefined ? body : JSON.stringify(json),
  });
  for (const value of response.headers.getSetCookie?.() ?? []) {
    const pair = value.split(';', 1)[0];
    const i = pair.indexOf('=');
    if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const responseText = await response.text();
  let data;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = { description: responseText.slice(0, 120) };
  }
  if (!response.ok) {
    throw new Error(
      `${method} ${route} HTTP ${response.status}: ${data?.code || data?.detail || JSON.stringify(data).slice(0, 180)}`,
    );
  }
  return data;
}

async function signIn() {
  const admin = JSON.parse(await fs.readFile(authConfig, 'utf8'));
  csrf = (await request('/api/v1/admin/identity/csrf')).csrfToken;
  const challenge = await request('/api/v1/admin/identity/challenges', {
    method: 'POST',
    mutate: true,
    json: { identifier: admin.identifier, password: admin.password },
  });
  await request('/api/v1/admin/identity/challenge-verifications', {
    method: 'POST',
    mutate: true,
    json: { challengeId: challenge.challengeId },
  });
  csrf = (await request('/api/v1/admin/identity/csrf')).csrfToken;
}

const manifest = JSON.parse(await fs.readFile(path.join(assetDir, 'manifest.json'), 'utf8'));
if (manifest.length !== 25) throw new Error('Taxonomy manifest must contain exactly 25 items');
// Account for the exact admin taxonomy and its versioned write model.
await signIn();
const all = (await request('/api/v1/admin/categories?limit=100')).items.filter(
  (x) => x.status === 'active',
);
const byName = new Map(all.map((x) => [x.name, x]));
if (all.length !== manifest.length || manifest.some(({ name }) => !byName.has(name))) {
  throw new Error(
    `Taxonomy mismatch: ${all.length} active local entries; expected manifest ${manifest.length}`,
  );
}
const landing = await request(`/api/v1/admin/merchandising/landings/${goalLandingId}`);
const home = await request('/api/v1/admin/merchandising/home-template');
const goals = home.sections.filter(
  (x) => x.sectionType === 'landing_row' && x.landingIds.includes(goalLandingId),
);
if (landing.items.length !== 6 || ![1, 2].includes(goals.length)) {
  throw new Error(
    `Expected six landing items and two duplicated goal sections, got ${landing.items.length} and ${goals.length}`,
  );
}
const names = goalSources.map(([name]) => name);
if (landing.items.some((x, i) => x.title !== names[i]))
  throw new Error('Goal landing item order changed; refusing to overwrite');
console.log(
  `Preflight: ${all.length} active taxonomy entries; ${landing.items.length} goal icons; ${goals.length} duplicated sections`,
);
if (!apply) {
  console.log('Read-only inspection complete. Use --apply to upload and update LOCAL assets.');
  process.exit(0);
}

const statePath = path.join(assetDir, 'sync-state.json');
let state = {};
try {
  state = JSON.parse(await fs.readFile(statePath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
async function remember(key, assetId) {
  state[key] = assetId;
  await fs.writeFile(statePath, JSON.stringify(state, null, 2) + '\n');
}
async function waitReady(assetId) {
  for (let i = 0; i < 90; i++) {
    const media = await request('/api/v1/admin/media/' + assetId);
    if (media.state === 'ready') return media;
    if (media.state === 'failed' || media.state === 'retired')
      throw new Error('Media ' + assetId + ' entered ' + media.state);
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  throw new Error('Media processing timeout for ' + assetId);
}
async function upload(key, filename, buffer, contentType) {
  if (state[key]) {
    await waitReady(state[key]);
    return state[key];
  }
  const intent = await request('/api/v1/admin/media/upload-intents', {
    method: 'POST',
    mutate: true,
    json: { filename, contentType, sizeBytes: buffer.length },
  });
  const receipt = await request(`/api/v1/admin/media/${intent.assetId}/source`, {
    method: 'PUT',
    mutate: true,
    contentType,
    body: buffer,
  });
  await request(`/api/v1/admin/media/${intent.assetId}/finalize`, {
    method: 'POST',
    mutate: true,
    json: {
      uploadIntentId: intent.uploadIntentId,
      sourceVersion: receipt.sourceVersion,
      sha256: receipt.sha256,
    },
  });
  await waitReady(intent.assetId);
  await remember(key, intent.assetId);
  return intent.assetId;
}

let changedCategories = 0;
for (const item of manifest) {
  const assetId = await upload(
    'category:' + item.slug,
    item.filename,
    await fs.readFile(path.join(assetDir, item.filename)),
    'image/webp',
  );
  const current = await request('/api/v1/admin/categories/' + byName.get(item.name).id);
  if (current.mediaAssetId !== assetId) {
    await request('/api/v1/admin/categories/' + current.id, {
      method: 'PATCH',
      mutate: true,
      version: current.version,
      json: { mediaAssetId: assetId },
    });
    changedCategories++;
  }
  console.log(`Taxonomy: ${item.slug} (${changedCategories} patched)`);
}

const goalMedia = [];
for (const [name, sourceFilename] of goalSources) {
  const response = await fetch(
    'https://daromarket.com/wp-content/uploads/2025/01/' + sourceFilename,
  );
  if (!response.ok || !(response.headers.get('content-type') || '').includes('image/png')) {
    throw new Error(`Official image unavailable: ${sourceFilename}`);
  }
  goalMedia.push(
    await upload(
      'goal:' + sourceFilename,
      sourceFilename,
      Buffer.from(await response.arrayBuffer()),
      'image/png',
    ),
  );
  console.log(`Goal icon: ${name}`);
}
const latestLanding = await request(`/api/v1/admin/merchandising/landings/${goalLandingId}`);
const rewrittenItems = latestLanding.items.map((x, i) => ({
  targetType: x.targetType,
  targetId: x.targetId,
  title: x.title,
  mediaAssetId: goalMedia[i],
  targetUrl: x.targetUrl,
  openInNewTab: x.openInNewTab,
  background: x.background,
}));
if (latestLanding.items.some((item, i) => item.mediaAssetId !== goalMedia[i])) {
  await request(`/api/v1/admin/merchandising/landings/${goalLandingId}`, {
    method: 'PATCH',
    mutate: true,
    version: latestLanding.version,
    json: { items: rewrittenItems },
  });
}
const latestHome = await request('/api/v1/admin/merchandising/home-template');
const duplicateSections = latestHome.sections.filter(
  (x) => x.sectionType === 'landing_row' && x.landingIds.includes(goalLandingId),
);
if (duplicateSections.length < 1 || duplicateSections.length > 2)
  throw new Error('Unexpected goal section count');
if (duplicateSections.length === 2) {
  const second = duplicateSections[1].id;
  const sections = latestHome.sections
    .filter((x) => x.id !== second)
    .map((x) => ({
      sectionType: x.sectionType,
      title: x.title,
      enabled: x.enabled,
      maxItems: x.maxItems,
      productCollectionId: x.productCollectionId,
      bannerListId: x.bannerListId,
      bannerIds: x.bannerIds,
      landingIds: x.landingIds,
      brandIds: x.brandIds,
      categoryIds: x.categoryIds,
      readingsSource: x.readingsSource,
      readingArticleIds: x.readingArticleIds,
      readingCategoryId: x.readingCategoryId,
      readingTagId: x.readingTagId,
      displayStyle: x.displayStyle,
    }));
  const draft = await request('/api/v1/admin/merchandising/home-template', {
    method: 'PUT',
    mutate: true,
    version: latestHome.version,
    json: {
      sections,
      reason: 'Remove duplicate goal landing section; preserve all other home sections',
    },
  });
  const published = await request('/api/v1/admin/merchandising/home-template/publish', {
    method: 'POST',
    mutate: true,
    version: draft.version,
    json: { reason: 'Present goal navigation once after restoring matching official icons' },
  });
  console.log('Published home revision ' + published.publishedRevisionNumber);
}
console.log(
  `Completed: ${changedCategories} taxonomy updates; six official icons; one goal section remains.`,
);
