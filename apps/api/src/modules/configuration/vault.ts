import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { sql } from 'kysely';
import {
  readDatabaseConfig,
  loadBackendConfig,
  readConfigScope,
  readConfigVaultKey,
  originalConfigValue,
  loadBackendWithRuntimeOverlay,
  type BackendConfig,
  type RuntimeConfigScope,
} from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit } from '../../foundation/records.js';
import type { Actor, Database, TransactionContext } from '../../foundation/transaction.js';
import { configField, editableConfigFields, protectedConfigFields } from './catalog.js';

type Scope = RuntimeConfigScope;
type VaultRow = {
  key: string;
  version: string;
  cipher_text: string;
  updated_at: Date;
  updated_by: string;
};

const activeVersions = new Map<string, string>();
const scope = readConfigScope;
const vaultKey = readConfigVaultKey;

export function encryptConfigValue(
  value: string,
  environment: Scope,
  name: string,
  key: Buffer,
): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(`daromarket:config:v1:${environment}:${name}`));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return 'v1:' + Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

export function decryptConfigValue(
  value: string,
  environment: Scope,
  name: string,
  key: Buffer,
): string {
  if (!value.startsWith('v1:')) throw new Error('Unsupported config vault envelope');
  const bytes = Buffer.from(value.slice(3), 'base64');
  if (bytes.length < 29) throw new Error('Invalid config vault envelope');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(`daromarket:config:v1:${environment}:${name}`));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}

async function rows(tx: Database | TransactionContext, environment: Scope): Promise<VaultRow[]> {
  return (
    await sql<VaultRow>`select key,version::text,cipher_text,updated_at,updated_by::text
    from admin_runtime_configuration where scope=${environment}`.execute(tx)
  ).rows;
}

function decrypted(rowSet: VaultRow[], environment: Scope, key: Buffer): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rowSet) {
    if (!configField(row.key)) throw new Error('Unrecognized vault configuration');
    result[row.key] = decryptConfigValue(row.cipher_text, environment, row.key, key);
  }
  return result;
}

/** The API and worker both load the same vault snapshot at boot. Changes are never hot-applied. */
export async function loadRuntimeConfig(): Promise<BackendConfig> {
  const environment = scope();
  const key = vaultKey();
  if (!!environment !== !!key) throw new Error('Incomplete config vault bootstrap');
  if (!environment || !key) return loadBackendConfig();
  const database = createDatabase(readDatabaseConfig(), () => undefined);
  try {
    const found = await rows(database.db, environment);
    const overlay = decrypted(found, environment, key);
    const config = loadBackendWithRuntimeOverlay(overlay);
    activeVersions.clear();
    for (const row of found) activeVersions.set(`${environment}:${row.key}`, row.version);
    return config;
  } finally {
    await database.close();
  }
}

export type ConfigCenterView = {
  scope: Scope | 'unconfigured';
  vaultReady: boolean;
  requiresServiceRestart: boolean;
  items: Array<{
    key: string;
    title: string;
    service: string;
    kind: 'secret' | 'setting' | 'deployment';
    hint: string;
    configured: boolean;
    source: 'vault' | 'environment' | 'unset';
    version: string;
    appliedToApi: boolean;
    updatedAt: string | null;
    updatedBy: string | null;
    value?: string;
  }>;
};

export async function configurationView(tx: TransactionContext): Promise<ConfigCenterView> {
  const environment = scope();
  const key = vaultKey();
  const stored = environment ? await rows(tx, environment) : [];
  const byKey = new Map(stored.map((entry) => [entry.key, entry]));
  const items: ConfigCenterView['items'] = editableConfigFields.map((field) => {
    const saved = byKey.get(field.key);
    const original = originalConfigValue(field.key);
    const configured = !!saved || !!original;
    const view: ConfigCenterView['items'][number] = {
      key: field.key,
      title: field.title,
      service: field.service,
      kind: field.kind,
      hint: field.hint,
      configured,
      source: saved ? 'vault' : original ? 'environment' : 'unset',
      version: saved?.version ?? '1',
      appliedToApi: saved
        ? activeVersions.get(`${environment}:${field.key}`) === saved.version
        : true,
      updatedAt: saved?.updated_at.toISOString() ?? null,
      updatedBy: saved?.updated_by ?? null,
    };
    if (field.kind === 'setting') {
      if (saved && environment && key)
        view.value = decryptConfigValue(saved.cipher_text, environment, field.key, key);
      else if (!saved && original) view.value = original;
    }
    return view;
  });
  for (const protectedField of protectedConfigFields)
    for (const name of protectedField.keys)
      items.push({
        key: name,
        title: protectedField.title,
        service: protectedField.service,
        kind: 'deployment',
        hint: 'فقط از محیط استقرار/Secret Store قابل تغییر است.',
        configured: !!originalConfigValue(name),
        source: originalConfigValue(name) ? 'environment' : 'unset',
        version: '1',
        appliedToApi: true,
        updatedAt: null,
        updatedBy: null,
      });
  return {
    scope: environment ?? 'unconfigured',
    vaultReady: !!environment && !!key,
    requiresServiceRestart: stored.some(
      (row) => activeVersions.get(`${environment}:${row.key}`) !== row.version,
    ),
    items,
  };
}

/** Write-only replacement. The caller must pass a fresh MFA-authenticated staff context. */
export async function replaceConfiguration(
  tx: TransactionContext,
  actor: Actor,
  name: string,
  expected: string | undefined,
  value: string,
  reason: string,
  proofStrength: 'password' | 'password_totp',
  capabilities: readonly string[],
): Promise<ConfigCenterView> {
  const field = configField(name);
  if (!field) throw new DomainError('ResourceNotFound');
  if (
    field.kind === 'secret' &&
    (!capabilities.includes('system.config.rotate') || proofStrength !== 'password_totp')
  )
    throw new DomainError('PermissionDenied');
  if (!field.validate(value) || reason.trim().length < 8 || reason.length > 300)
    throw new DomainError('ValidationError');
  const environment = scope();
  const key = vaultKey();
  if (!environment || !key) throw new DomainError('ServiceUnavailable');
  const current = await rows(tx, environment);
  const present = current.find((entry) => entry.key === name);
  requireVersion(present?.version ?? '1', expected);
  const overlay = decrypted(current, environment, key);
  overlay[name] = value;
  // Reject settings that would render either the API or worker unbootable.
  try {
    loadBackendWithRuntimeOverlay(overlay);
  } catch {
    throw new DomainError('ValidationError');
  }
  const encrypted = encryptConfigValue(value, environment, name, key);
  if (present) {
    const updated = await sql<{ version: string }>`update admin_runtime_configuration
      set cipher_text=${encrypted},version=version+1,updated_at=now(),updated_by=${actor.principalId}
      where scope=${environment} and key=${name} and version=${expected}::bigint
      returning version::text`.execute(tx);
    if (updated.rows.length !== 1) throw new DomainError('Conflict');
  } else {
    await sql`insert into admin_runtime_configuration(scope,key,cipher_text,version,updated_by)
      values(${environment},${name},${encrypted},2,${actor.principalId})`.execute(tx);
  }
  await audit(
    tx,
    actor,
    'system.configuration.replaced',
    'RuntimeConfiguration',
    '00000000-0000-0000-0000-000000000093',
    [name],
    reason.trim(),
  );
  return configurationView(tx);
}
