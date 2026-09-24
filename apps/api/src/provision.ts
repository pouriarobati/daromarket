import { randomBytes } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadBackendConfig } from './config/environment.js';
import { loadSecurityConfig } from './config/security.js';
import { createDatabase } from './foundation/database.js';
import { createLogger } from './foundation/logging.js';
import { provisionReferences } from './workflows/provision.js';
import { provisionStaff, disableStaff } from './modules/identity/application.js';
async function main(): Promise<void> {
  const config = loadBackendConfig(),
    security = loadSecurityConfig();
  const db = createDatabase(config.database, createLogger(config, 'tooling'));
  try {
    if (process.argv[2] === 'references') {
      await provisionReferences(db.db, security.publicOrigin);
      process.stdout.write(
        'Technical references provisioned; no staff or commerce records created.\n',
      );
    } else if (
      ['staff', 'disable-staff'].includes(process.argv[2] ?? '') &&
      process.argv[3] === '--input-file' &&
      process.argv.length === 5
    ) {
      const path = process.argv[4]!;
      const stat = await lstat(path);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16384)
        throw new Error('Private input file required');
      if (process.platform === 'win32') {
        const { stdout } = await promisify(execFile)(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '$acl=Get-Acl -LiteralPath $env:DARO_PROVISION_INPUT; $bad=$acl.Access | Where-Object { $_.AccessControlType -eq "Allow" -and $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -in @("S-1-1-0","S-1-5-11","S-1-5-32-545") }; if($bad){exit 1}; "private"',
          ],
          { env: { ...process.env, DARO_PROVISION_INPUT: path }, windowsHide: true },
        );
        if (stdout.trim() !== 'private') throw new Error('Private input ACL required');
      } else if ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.())
        throw new Error('Private input ownership required');
      const input: unknown = JSON.parse(await readFile(path, 'utf8'));
      if (!input || typeof input !== 'object') throw new Error('Invalid input');
      const v = input as Record<string, unknown>;
      const text = (key: string) => {
        const x = v[key];
        if (typeof x !== 'string') throw new Error('Invalid input');
        return x;
      };
      const strings = (key: string) => {
        const x = v[key];
        if (!Array.isArray(x) || !x.every((i) => typeof i === 'string') || x.length > 40)
          throw new Error('Invalid input');
        return x;
      };
      if (process.argv[2] === 'disable-staff') {
        await disableStaff(db.db, text('principalId'), text('reason'));
        process.stdout.write('Staff disabled and all sessions revoked.\n');
        return;
      }
      const encodedSeed = security.staffTotpRequired ? text('totpSeedBase64') : '';
      if (security.staffTotpRequired && !/^[A-Za-z0-9+/]{27,86}={0,2}$/.test(encodedSeed))
        throw new Error('Invalid seed');
      const id = await provisionStaff(db.db, security, {
        identifier: text('identifier'),
        displayName: text('displayName'),
        password: text('password'),
        totpSeed: security.staffTotpRequired ? Buffer.from(encodedSeed, 'base64') : randomBytes(20),
        enrollmentCode: security.staffTotpRequired ? text('enrollmentCode') : '',
        roles: strings('roles'),
        additionalCapabilities: strings('additionalCapabilities'),
        grantScope: strings('grantScope'),
        reason: text('reason'),
      });
      process.stdout.write(
        (security.staffTotpRequired
          ? 'Staff provisioned with verified MFA: '
          : 'Staff provisioned for local password-only development: ') +
          id +
          '\n',
      );
    } else throw new Error('Invalid provisioning command');
  } finally {
    await db.close();
  }
}
await main().catch(() => {
  process.stderr.write(
    'Provisioning failed. Verify private input permissions, enrollment proof, references and connectivity. No secret values are logged.\n',
  );
  process.exitCode = 1;
});
