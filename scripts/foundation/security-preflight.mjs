import { execFile as execFileCallback } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { root } from './process.mjs';

const execFile = promisify(execFileCallback);
const allowedEnvFiles = new Set([
  '.env.example',
  'apps/admin/.env.example',
  'apps/api/.env.example',
  'apps/storefront/.env.example',
]);

function forbiddenTrackedPath(path) {
  if (allowedEnvFiles.has(path)) return false;
  return (
    /(^|\/)\.env(?:\.|$)/.test(path) ||
    /\.(?:pem|p12|pfx|key)$/i.test(path) ||
    /(^|\/)(?:id_rsa|id_ed25519)(?:\.|$)/i.test(path)
  );
}

// Example files are tracked by design, but they must never contain usable credentials.
// Check values without ever including their contents in errors or logs.
export function assertEmptyExampleSecrets(path, source) {
  for (const line of source.split(/\r?\n/)) {
    const assignment = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!assignment) continue;
    const [, key, value] = assignment;
    const sensitive =
      /(?:_KEY|_SECRET|_TOKEN|_PASSWORD|_AUTHORIZATION|_USERNAME|_CLIENT_ID|_MERCHANT)$/.test(
        key,
      ) || /^(?:DARO_DB_URL|DARO_MIGRATION_DB_URL|DARO_TEST_MIGRATION_DB_URL)$/.test(key);
    if (sensitive && value.trim() !== '' && value.trim() !== "''" && value.trim() !== '""')
      throw new Error(`Populated secret in tracked example: ${path}: ${key}`);
  }
}

const secretPatterns = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /DARO_IDENTITY_(?:LOOKUP|ENCRYPTION)_KEY\s*=\s*[a-f0-9]{64}/i,
  /NEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|PASSWORD|TOKEN|PRIVATE_KEY)\s*=/,
];

export async function runSecurityPreflight() {
  const { stdout } = await execFile('git', ['ls-files', '-z'], {
    cwd: root,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
    encoding: 'utf8',
  });
  const files = stdout.split('\0').filter(Boolean);
  const forbidden = files.filter(forbiddenTrackedPath);
  if (forbidden.length)
    throw new Error('Forbidden tracked secret-bearing files: ' + forbidden.join(', '));

  for (const path of files) {
    let body;
    try {
      body = await readFile(resolve(root, path));
    } catch {
      continue;
    }
    if (body.includes(0)) continue;
    const text = body.toString('utf8');
    if (allowedEnvFiles.has(path)) assertEmptyExampleSecrets(path, text);
    for (const pattern of secretPatterns)
      if (pattern.test(text)) throw new Error(`Potential tracked secret in ${path}`);
  }

  const ignore = await readFile(resolve(root, '.gitignore'), 'utf8');
  for (const required of ['.local/', '.env', '*.pem', '*.key'])
    if (!ignore.includes(required)) throw new Error(`Missing secret ignore rule: ${required}`);

  console.log(`PASS: tracked-secret preflight scanned ${files.length} files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runSecurityPreflight().catch((error) => {
    process.stderr.write(
      (error instanceof Error ? error.message : 'Security preflight failed') + '\n',
    );
    process.exitCode = 1;
  });
