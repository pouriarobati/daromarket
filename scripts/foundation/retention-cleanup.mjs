import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './process.mjs';

const api = (path) => import(pathToFileURL(resolve(root, 'apps/api/dist', path)).href);
const [{ loadBackendConfig, assertTestDatabase }, { createDatabase }, { createLogger }, retention] =
  await Promise.all([
    api('config/environment.js'),
    api('foundation/database.js'),
    api('foundation/logging.js'),
    api('foundation/retention.js'),
  ]);

const policy = retention.retentionPolicyFromEnvironment(process.env);
if (!policy) throw new Error('Retention policy is not configured');

const config = loadBackendConfig();
if (config.environment === 'test') assertTestDatabase(config.database, config.environment);
const database = createDatabase(
  config.database,
  createLogger(config, 'tooling', () => {}),
);

try {
  const preview = await retention.retentionPreview(database.db, policy);
  const execute = process.argv.includes('--execute');
  if (!execute) {
    process.stdout.write(JSON.stringify({ mode: 'dry-run', policy, preview }, null, 2) + '\n');
  } else {
    if (process.env.DARO_RETENTION_EXECUTE !== 'true')
      throw new Error('DARO_RETENTION_EXECUTE=true is required for destructive cleanup');
    const deleted = await retention.runRetentionSweep(database.db, policy);
    process.stdout.write(
      JSON.stringify(
        {
          mode: 'execute',
          policy,
          preview,
          deleted,
          postPreview: await retention.retentionPreview(database.db, policy),
        },
        null,
        2,
      ) + '\n',
    );
  }
} finally {
  await database.close();
}
