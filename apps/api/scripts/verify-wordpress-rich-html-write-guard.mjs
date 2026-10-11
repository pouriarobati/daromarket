import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { updateArticle } from '../dist/modules/content/application.js';
import { DomainError } from '../dist/foundation/domain-error.js';

// Integration regression: deliberately run against a loopback DEVELOPMENT DB.
// Never run against staging or production; all transactions explicitly roll back.
const target = new URL(process.env.DARO_DB_URL ?? 'postgres://invalid/');
if (
  process.env.DARO_ENV !== 'development' ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)
)
  throw new Error('Refusing to inspect or alter a nonlocal development database');

const pool = new pg.Pool({ connectionString: process.env.DARO_DB_URL, max: 1 });
const db = new Kysely({ dialect: new PostgresDialect({ pool }) });
const ROLLBACK = Symbol('rollback-verified');
let verified = false;
try {
  try {
    await db.transaction().execute(async (tx) => {
      const match = (
        await sql`
        select w.article_id, a.version::text version, w.source_sha256
        from content_article_wordpress_legacy w
        join content_article a on a.id = w.article_id
        order by w.wordpress_id limit 1
      `.execute(tx)
      ).rows[0];
      assert.ok(match, 'Expected a migrated WordPress article');
      const actor = {
        principalId: randomUUID(),
        serviceCode: null,
        operationId: randomUUID(),
        requestId: randomUUID(),
      };
      await assert.rejects(
        updateArticle(tx, actor, match.article_id, match.version, {}),
        (error) =>
          error instanceof DomainError &&
          error.code === 'InvalidStateTransition' &&
          error.meta?.reasonCode === 'LegacyHtmlEditorRequired',
      );
      const unchanged = (
        await sql`
        select a.version::text version, w.source_sha256
        from content_article_wordpress_legacy w
        join content_article a on a.id=w.article_id
        where w.article_id=${match.article_id}
      `.execute(tx)
      ).rows[0];
      assert.equal(unchanged.version, match.version);
      assert.equal(unchanged.source_sha256, match.source_sha256);
      verified = true;
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  assert.ok(verified, 'Guard not exercised');
  console.log(
    'PASS: imported WordPress article is read-only in the legacy block editor; original HTML and version unchanged; transaction rolled back',
  );
} finally {
  await db.destroy();
}
