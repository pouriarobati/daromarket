import { sql } from 'kysely';
import { loadBackendConfig } from './config/environment.js';
import { loadSecurityConfig } from './config/security.js';
import { createDatabase } from './foundation/database.js';
import { createLogger } from './foundation/logging.js';
import { serviceActor } from './foundation/transaction.js';
import { mediaApplication, mediaProfile } from './modules/media/application.js';

function limitFromArgs(args: string[]): number {
  const raw = args.find((arg) => arg.startsWith('--limit='));
  if (!raw) return 250;
  const value = Number(raw.slice('--limit='.length));
  if (!Number.isInteger(value) || value < 1 || value > 5000) throw new Error('Invalid --limit');
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const config = loadBackendConfig();
  if (config.environment === 'production' && apply && !args.includes('--confirm-production'))
    throw new Error('Production reprocessing requires --confirm-production');

  const logger = createLogger(config, 'tooling', () => {});
  const database = createDatabase(config.database, logger);
  const media = mediaApplication(database.db, config.storage, loadSecurityConfig());
  const limit = limitFromArgs(args);
  try {
    const rows = (
      await sql<{ id: string }>`
        select distinct a.id
        from media_asset a
        join product_media pm on pm.media_asset_id=a.id
        where a.state='ready'
          and a.source_version is not null
          and not exists (
            select 1
            from media_derivative d
            where d.asset_id=a.id
              and d.manifest_version=a.manifest_version
              and d.object_key like ${'%/' + mediaProfile + '/%'}
          )
        order by a.id
        limit ${limit}
      `.execute(database.db)
    ).rows;

    if (!apply) {
      process.stdout.write(
        JSON.stringify(
          {
            mode: 'dry-run',
            profile: mediaProfile,
            candidates: rows.length,
            limit,
            assetIds: rows.map((row) => row.id),
          },
          null,
          2,
        ) + '\n',
      );
      return;
    }

    let completed = 0;
    for (const row of rows) {
      await media.reprocessReady(serviceActor('media.reprocessor'), row.id);
      completed++;
      process.stdout.write('normalized ' + completed + '/' + rows.length + '\n');
    }
    process.stdout.write(
      JSON.stringify({ mode: 'apply', profile: mediaProfile, completed, requested: rows.length }) +
        '\n',
    );
  } finally {
    media.close();
    await database.close();
  }
}

await main().catch((error) => {
  process.stderr.write(
    (error instanceof Error ? error.message : 'Product media reprocessing failed') + '\n',
  );
  process.exitCode = 1;
});
