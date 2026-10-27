/** Rebuild LOCAL taxonomy & goal artwork after WebP-alpha media profile v3 deploy. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const option = (key) => argv[argv.indexOf(key) + 1];
if (!argv.includes('--assets') || !argv.includes('--auth-config') || !argv.includes('--apply')) {
  throw new Error('Requires --assets <local-generated-dir> --auth-config <local-file> --apply');
}
const assets = path.resolve(option('--assets'));
const config = JSON.parse(await fs.readFile(path.resolve(option('--auth-config')), 'utf8'));
const state = JSON.parse(await fs.readFile(path.join(assets, 'sync-state.json'), 'utf8'));
const ids = [...new Set(Object.values(state))];
if (Object.keys(state).length !== 31 || ids.length !== 31) {
  throw new Error('Requires 25 taxonomy plus 6 unique goal asset IDs');
}
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const requireApi = createRequire(
  path.join(process.env.DARO_IMAGE_DEPENDENCY_ROOT || repo, 'apps/api/package.json'),
);
const sharp = requireApi('sharp');
const base = 'http://localhost:4173';
const cookies = new Map();
let csrf = '';

async function call(route, { method = 'GET', body, version } = {}) {
  const headers = { Accept: 'application/json', Origin: base };
  if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    headers['Idempotency-Key'] = 'reprocess-local-art-' + randomUUID();
    headers['X-CSRF-Token'] = csrf;
  }
  if (version) headers['If-Match'] = `"v${version}"`;
  const response = await fetch(base + route, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const raw of response.headers.getSetCookie?.() ?? []) {
    const pair = raw.split(';', 1)[0];
    const i = pair.indexOf('=');
    if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok)
    throw new Error(method + ' ' + route + ' -> HTTP ' + response.status + ' / ' + data?.code);
  return data;
}

csrf = (await call('/api/v1/admin/identity/csrf')).csrfToken;
const challenge = await call('/api/v1/admin/identity/challenges', {
  method: 'POST',
  body: { identifier: config.identifier, password: config.password },
});
await call('/api/v1/admin/identity/challenge-verifications', {
  method: 'POST',
  body: { challengeId: challenge.challengeId },
});
csrf = (await call('/api/v1/admin/identity/csrf')).csrfToken;

let complete = 0;
for (const [key, id] of Object.entries(state)) {
  const get = () => call('/api/v1/admin/media/' + id);
  let media = await get();
  if (media.state !== 'ready') throw new Error(`${key}: unexpected starting state ${media.state}`);
  const oldManifest = media.manifest.manifestVersion;
  await call('/api/v1/admin/media/' + id + '/reprocess', {
    method: 'POST',
    version: media.version,
    body: {
      reason: 'Regenerate transparency-preserving WebP-v3 derivatives for local taxonomy artwork',
    },
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    media = await get();
    if (media.state === 'ready') break;
    if (media.state === 'failed') throw new Error(`${key}: failed processing`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (media.state !== 'ready') throw new Error(`${key}: reprocessing timed out`);
  const derivatives = media.manifest?.derivatives ?? [];
  const webp = derivatives.find((x) => x.profile === 'webp-320');
  if (!webp) throw new Error(`${key}: missing WebP derivative`);
  const response = await fetch(webp.url);
  if (!response.ok) throw new Error(`${key}: derivative HTTP ${response.status}`);
  const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  if (!image.hasAlpha) throw new Error(`${key}: WebP derivative has lost alpha`);
  if (media.manifest.manifestVersion === oldManifest && oldManifest === '1') {
    throw new Error(`${key}: manifest did not advance from old opaque profile`);
  }
  console.log(
    `${++complete}/${ids.length}: ${key}, manifest ${media.manifest.manifestVersion}, alpha ${image.hasAlpha}`,
  );
}
console.log(`PASS: ${complete} category/goal images now have transparent public WebP derivatives.`);
