import { ConfigurationError, readEnvironment } from './environment.js';
export interface SecurityConfig {
  key: Buffer;
  encryptionKey: Buffer;
  keyVersion: string;
  adminOrigin: string;
  publicOrigin: string;
  mediaOrigin: string;
  staffTotpRequired: boolean;
}
export function loadSecurityConfig(env: NodeJS.ProcessEnv = process.env): SecurityConfig {
  const environment = readEnvironment(env);
  const key = (name: string) => {
    const raw = env[name];
    if (!raw || !/^[a-f0-9]{64}$/.test(raw)) throw new ConfigurationError([name]);
    return Buffer.from(raw, 'hex');
  };
  const origin = (name: string) => {
    const raw = env[name];
    if (!raw) throw new ConfigurationError([name]);
    const url = new URL(raw);
    if (
      url.origin !== raw ||
      url.username ||
      url.password ||
      (url.protocol !== 'https:' &&
        !(
          environment !== 'production' &&
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)
        ))
    )
      throw new ConfigurationError([name]);
    return raw;
  };
  const keyVersion = env['DARO_IDENTITY_KEY_VERSION'];
  if (!keyVersion || !/^[a-z0-9._-]{1,64}$/.test(keyVersion))
    throw new ConfigurationError(['DARO_IDENTITY_KEY_VERSION']);
  const lookupKey = key('DARO_IDENTITY_LOOKUP_KEY');
  const encryptionKey = key('DARO_IDENTITY_ENCRYPTION_KEY');
  if (lookupKey.equals(encryptionKey))
    throw new ConfigurationError(['DARO_IDENTITY_LOOKUP_KEY', 'DARO_IDENTITY_ENCRYPTION_KEY']);
  const adminOrigin = origin('DARO_ADMIN_ORIGIN');
  const publicOrigin = origin('DARO_PUBLIC_ORIGIN');
  const mediaOrigin = origin('DARO_MEDIA_ORIGIN');
  const disableStaffTotp = env['DARO_DEV_DISABLE_STAFF_TOTP'] ?? 'false';
  if (!['true', 'false'].includes(disableStaffTotp))
    throw new ConfigurationError(['DARO_DEV_DISABLE_STAFF_TOTP']);
  if (
    disableStaffTotp === 'true' &&
    (environment !== 'development' ||
      !['localhost', '127.0.0.1'].includes(new URL(adminOrigin).hostname))
  )
    throw new ConfigurationError(['DARO_DEV_DISABLE_STAFF_TOTP']);
  return {
    key: lookupKey,
    encryptionKey,
    keyVersion,
    adminOrigin,
    publicOrigin,
    mediaOrigin,
    staffTotpRequired: disableStaffTotp !== 'true',
  };
}
