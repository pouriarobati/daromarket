import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';

export async function importedArticleHtml(
  tx: TransactionContext,
  articleId: string,
): Promise<string | null> {
  const rows = await sql<{ public_content_html: string }>`
    select public_content_html
    from content_article_wordpress_legacy
    where article_id=${articleId}
  `.execute(tx);
  return rows.rows[0]?.public_content_html ?? null;
}
