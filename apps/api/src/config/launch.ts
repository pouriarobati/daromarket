import { ConfigurationError, loadBackendConfig } from './environment.js';
import { loadSecurityConfig } from './security.js';

export interface LaunchEnvironmentSummary {
  environment: 'production';
  release: string;
  telemetry: true;
  adminOrigin: string;
  publicOrigin: string;
  mediaOrigin: string;
}

export function validateLaunchEnvironment(env: NodeJS.ProcessEnv): LaunchEnvironmentSummary {
  const backend = loadBackendConfig(env);
  const security = loadSecurityConfig(env);
  const errors: string[] = [];
  if (backend.environment !== 'production') errors.push('DARO_ENV');
  if (backend.release === 'local') errors.push('DARO_RELEASE');
  if (!backend.telemetry.enabled || !backend.telemetry.endpoint)
    errors.push('DARO_TELEMETRY_ENABLED', 'DARO_OTLP_ENDPOINT');
  if (security.adminOrigin === security.publicOrigin)
    errors.push('DARO_ADMIN_ORIGIN', 'DARO_PUBLIC_ORIGIN');
  if (env['DARO_MIGRATION_DB_URL']) errors.push('DARO_MIGRATION_DB_URL_RUNTIME_FORBIDDEN');
  if (errors.length) throw new ConfigurationError(errors);
  return {
    environment: 'production',
    release: backend.release,
    telemetry: true,
    adminOrigin: security.adminOrigin,
    publicOrigin: security.publicOrigin,
    mediaOrigin: security.mediaOrigin,
  };
}
