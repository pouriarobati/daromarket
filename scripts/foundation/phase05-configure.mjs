import { randomBytes } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from './process.mjs';
// Add new local identity keys exactly once. Existing infrastructure credentials are untouched.
const contents = {
  DARO_IDENTITY_LOOKUP_KEY: randomBytes(32).toString('hex'),
  DARO_IDENTITY_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  DARO_IDENTITY_KEY_VERSION: 'local-v1',
  DARO_ADMIN_ORIGIN: 'http://localhost:4173',
  DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
  DARO_MEDIA_ORIGIN: 'http://localhost:3100',
};
try {
  await writeFile(
    resolve(root, '.local/security.env'),
    Object.entries(contents)
      .map(([k, v]) => k + '=' + JSON.stringify(v))
      .join('\n') + '\n',
    { flag: 'wx', mode: 0o600 },
  );
  console.log('Created private local identity configuration; no staff accounts provisioned.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Existing identity configuration preserved.');
}
const apiProfile = resolve(root, '.local/api.env');
const apiContents = await readFile(apiProfile, 'utf8');
if (!/^DARO_TRUST_PROXY_CIDRS=/m.test(apiContents)) {
  await appendFile(apiProfile, '\nDARO_TRUST_PROXY_CIDRS="127.0.0.1/32,::1/128"\n');
  console.log('Configured loopback-only trust for the local Storefront gateway.');
}
if (!/^DARO_DEV_DISABLE_STAFF_TOTP=/m.test(apiContents)) {
  const separator = apiContents.endsWith('\n') ? '' : '\n';
  await appendFile(apiProfile, separator + 'DARO_DEV_DISABLE_STAFF_TOTP="true"\n');
  console.log('Enabled localhost-only password login for the local API profile.');
}
