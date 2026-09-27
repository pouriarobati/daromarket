import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, assertRuntime } from './process.mjs';
import { runSecurityPreflight } from './security-preflight.mjs';
import { runObservabilityPreflight } from './observability-preflight.mjs';

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

async function text(path) {
  return readFile(resolve(root, path), 'utf8');
}

async function exists(path) {
  try {
    await access(resolve(root, path));
    return true;
  } catch {
    return false;
  }
}

function sorted(values) {
  return [...values].sort();
}

assertRuntime();
await runSecurityPreflight();
await runObservabilityPreflight();
const blockers = JSON.parse(await text('docs/deployment/launch-blockers.json'));
requireCheck(blockers.schemaVersion === 1, 'Unsupported launch blocker schema');
requireCheck(blockers.scope === 'target-production-launch', 'Unexpected launch blocker scope');
const questions = await text('docs/requirements/open-questions.md');
const classD = new Set(
  [...questions.matchAll(/^\| (Q-[A-Z]+-[0-9]+) \| .* \| D \|/gm)].map((match) => match[1]),
);
const registered = new Set(blockers.blockers.map((item) => item.id));
requireCheck(
  JSON.stringify(sorted(classD)) === JSON.stringify(sorted(registered)),
  'Launch blocker registry is not synchronized with Class-D questions',
);
for (const item of blockers.blockers) {
  requireCheck(item.class === 'D' && item.state === 'open', `Invalid blocker state: ${item.id}`);
  requireCheck(typeof item.gate === 'string' && item.gate.length > 10, `Missing gate: ${item.id}`);
}
for (const path of blockers.preparedEvidence)
  requireCheck(await exists(path), `Missing prepared launch evidence: ${path}`);

const manifest = JSON.parse(await text('package.json'));
requireCheck(manifest.packageManager === 'pnpm@12.3.4', 'Pinned pnpm changed');
requireCheck(manifest.engines?.node === '24.21.0', 'Pinned Node changed');

const dockerfile = await text('infrastructure/Dockerfile');
requireCheck(!/\blatest\b/i.test(dockerfile), 'Dockerfile must not use latest tags');
requireCheck(
  dockerfile.includes('node:24.21.0-bookworm-slim@sha256:'),
  'Production Node base image must be digest pinned',
);
requireCheck(
  (dockerfile.match(/^USER node$/gm) ?? []).length >= 3,
  'Production images must run non-root',
);
const apiEnv = await text('apps/api/.env.example');
for (const key of [
  'DARO_ENV',
  'DARO_RELEASE',
  'DARO_DB_URL',
  'DARO_DB_TLS',
  'DARO_S3_ENDPOINT',
  'DARO_TELEMETRY_ENABLED',
  'DARO_IDENTITY_LOOKUP_KEY',
  'DARO_IDENTITY_ENCRYPTION_KEY',
  'DARO_ADMIN_ORIGIN',
  'DARO_PUBLIC_ORIGIN',
  'DARO_MEDIA_ORIGIN',
])
  requireCheck(apiEnv.includes(key + '='), `Missing API env inventory key: ${key}`);

const storefrontEnv = await text('apps/storefront/.env.example');
for (const key of ['DARO_ENV', 'DARO_API_ORIGIN', 'DARO_PUBLIC_ORIGIN', 'DARO_MEDIA_ORIGIN'])
  requireCheck(storefrontEnv.includes(key + '='), `Missing Storefront env inventory key: ${key}`);
requireCheck(
  !/^NEXT_PUBLIC_[A-Z0-9_]*=/m.test(storefrontEnv),
  'Storefront env inventory must not expose server secrets',
);

for (const path of [
  'apps/storefront/app/robots.txt/route.ts',
  'apps/storefront/app/sitemap.xml/route.ts',
  'apps/storefront/app/sitemap_index.xml/route.ts',
])
  requireCheck(await exists(path), `Missing SEO cutover route: ${path}`);

const redirectMap = await text('docs/seo/phase-42-redirect-map.csv');
const redirectRows = redirectMap.trimEnd().split(/\r?\n/).length - 1;
requireCheck(redirectRows === 89, `Redirect map row count changed: ${redirectRows}`);

console.log(
  `PASS: launch preflight static invariants; ${blockers.blockers.length} unresolved Class-D blockers are explicitly registered.`,
);
if (process.argv.includes('--assert-launchable') && blockers.blockers.length > 0) {
  console.error(
    'BLOCKED: target production launch still has unresolved gates: ' +
      blockers.blockers.map((item) => item.id).join(', '),
  );
  process.exitCode = 2;
}
