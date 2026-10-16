import { sql } from 'kysely';

// Adds query-time equivalence indexes without mutating the versioned fa-search-v1
// projection or changing any product/category/brand source data.
export async function up(db) {
  await sql
    .raw(
      `
    create index if not exists search_document_fa_folded_vector_idx
      on search_document using gin (to_tsvector('simple', translate(terms_alternate, 'آأإٱيكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ـًٌٍَُِّْٰ', 'اااایکی01234567890123456789')))
      where resource_kind='product' and visible;
    create index if not exists search_document_fa_folded_title_idx
      on search_document ((translate(title_normalized, 'آأإٱيكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ـًٌٍَُِّْٰ', 'اااایکی01234567890123456789')) text_pattern_ops)
      where resource_kind='product' and visible;
    create index if not exists category_fa_folded_name_prefix_idx
      on category ((lower(translate(name, 'آأإٱيكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ـًٌٍَُِّْٰ', 'اااایکی01234567890123456789'))) text_pattern_ops)
      where status='active';
    create index if not exists brand_fa_folded_name_prefix_idx
      on brand ((lower(translate(name, 'آأإٱيكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ـًٌٍَُِّْٰ', 'اااایکی01234567890123456789'))) text_pattern_ops)
      where status='active';
  `,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
    drop index if exists brand_fa_folded_name_prefix_idx;
    drop index if exists category_fa_folded_name_prefix_idx;
    drop index if exists search_document_fa_folded_title_idx;
    drop index if exists search_document_fa_folded_vector_idx;
  `,
    )
    .execute(db);
}
