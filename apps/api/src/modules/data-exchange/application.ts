import { sql } from 'kysely';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import * as catalog from '../catalog/application.js';
import * as taxonomy from '../taxonomy/application.js';

type ImportRow = {
  title: string;
  shortDescription: string | null;
  brandId: string | null;
  categoryIds: string[];
  primaryCategoryId: string | null;
  saleChannelMode: Schemas['SaleChannelMode'];
};

function csvEscape(value: string): string {
  return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}

function parseCsv(source: string): string[][] {
  if (Buffer.byteLength(source, 'utf8') > 2_000_000)
    throw new DomainError('ValidationError', { reasonCode: 'ImportFileTooLarge' });
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else field += char;
      continue;
    }
    if (char === '"') {
      if (field) throw new DomainError('ValidationError', { reasonCode: 'MalformedCsv' });
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new DomainError('ValidationError', { reasonCode: 'MalformedCsv' });
  row.push(field.replace(/\r$/, ''));
  if (row.some((value) => value.trim() !== '')) rows.push(row);
  return rows;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function decodeRows(source: string): { row: ImportRow; rowNumber: number; errors: string[] }[] {
  const rows = parseCsv(source);
  const header = rows.shift()?.map((value) => value.trim()) ?? [];
  const expected = [
    'title',
    'shortDescription',
    'brandId',
    'categoryIds',
    'primaryCategoryId',
    'saleChannelMode',
  ];
  if (header.length !== expected.length || header.some((value, index) => value !== expected[index]))
    throw new DomainError('ValidationError', { reasonCode: 'InvalidImportHeader' });
  if (!rows.length || rows.length > 500)
    throw new DomainError('ValidationError', { reasonCode: 'ImportRowLimit' });
  return rows.map((values, index) => {
    const errors: string[] = [];
    if (values.length !== expected.length) errors.push('column_count');
    const title = (values[0] ?? '').trim();
    const shortDescription = (values[1] ?? '').trim() || null;
    const brandId = (values[2] ?? '').trim() || null;
    const categoryIds = (values[3] ?? '')
      .split('|')
      .map((value) => value.trim())
      .filter(Boolean);
    const primaryCategoryId = (values[4] ?? '').trim() || null;
    const rawSaleChannelMode = (values[5] ?? '').trim();
    const saleChannelMode =
      rawSaleChannelMode === 'online_and_in_store' ||
      rawSaleChannelMode === 'in_store_only' ||
      rawSaleChannelMode === 'inherit_from_category'
        ? rawSaleChannelMode
        : null;
    if (!title || title.length > 300) errors.push('title');
    if (shortDescription && shortDescription.length > 4000) errors.push('short_description');
    if (brandId && !uuid.test(brandId)) errors.push('brand_id');
    if (categoryIds.length > 100 || new Set(categoryIds).size !== categoryIds.length)
      errors.push('category_ids');
    if (categoryIds.some((id) => !uuid.test(id))) errors.push('category_id');
    if (primaryCategoryId && !uuid.test(primaryCategoryId)) errors.push('primary_category_id');
    if (primaryCategoryId && !categoryIds.includes(primaryCategoryId))
      errors.push('primary_category_membership');
    if (!saleChannelMode) errors.push('sale_channel_mode');
    if (saleChannelMode === 'inherit_from_category' && !primaryCategoryId)
      errors.push('sale_channel_primary_category');
    return {
      rowNumber: index + 2,
      row: {
        title,
        shortDescription,
        brandId,
        categoryIds,
        primaryCategoryId,
        saleChannelMode: saleChannelMode ?? 'online_and_in_store',
      },
      errors,
    };
  });
}

export async function exportProducts(
  tx: TransactionContext,
): Promise<Schemas['ProductExportView']> {
  const ids = (
    await sql<{
      id: string;
    }>`select id from product order by updated_at desc,id desc limit 5000`.execute(tx)
  ).rows;
  const products = await Promise.all(ids.map((row) => catalog.getProduct(tx, row.id)));
  const header = [
    'id',
    'version',
    'title',
    'shortDescription',
    'brandId',
    'categoryIds',
    'primaryCategoryId',
    'saleChannelMode',
    'active',
  ];
  const lines = [header.join(',')];
  for (const product of products)
    lines.push(
      [
        product.id,
        product.version,
        product.title,
        product.shortDescription ?? '',
        product.brandId ?? '',
        product.categoryIds.join('|'),
        product.primaryCategoryId ?? '',
        product.saleChannelMode,
        product.active ? 'true' : 'false',
      ]
        .map((value) => csvEscape(value))
        .join(','),
    );
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    fileName: `daromarket-products-${stamp}.csv`,
    contentType: 'text/csv;charset=utf-8',
    content: '\uFEFF' + lines.join('\r\n') + '\r\n',
    count: products.length,
  };
}

export async function previewProductImport(
  tx: TransactionContext,
  source: string,
): Promise<Schemas['ProductImportPreview']> {
  const decoded = decodeRows(source);
  const rows: Schemas['ProductImportPreviewRow'][] = [];
  for (const item of decoded) {
    const errors = [...item.errors];
    if (!errors.length && item.row.brandId) {
      try {
        const brand = await taxonomy.getBrand(tx, item.row.brandId);
        if (brand.status !== 'active') errors.push('brand_inactive');
      } catch {
        errors.push('brand_not_found');
      }
    }
    if (!errors.length) {
      for (const categoryId of item.row.categoryIds) {
        try {
          const category = await taxonomy.getCategory(tx, categoryId);
          if (category.status === 'archived') errors.push('category_archived');
        } catch {
          errors.push('category_not_found');
        }
      }
    }
    rows.push({ row: item.rowNumber, valid: errors.length === 0, errors });
  }
  return {
    valid: rows.every((row) => row.valid),
    count: rows.length,
    validCount: rows.filter((row) => row.valid).length,
    invalidCount: rows.filter((row) => !row.valid).length,
    rows,
  };
}

export async function importProducts(
  tx: TransactionContext,
  actor: Actor,
  source: string,
  reason: string,
): Promise<Schemas['ProductImportResult']> {
  const preview = await previewProductImport(tx, source);
  if (!preview.valid)
    throw new DomainError('ValidationError', { reasonCode: 'ImportPreviewFailed' });
  const decoded = decodeRows(source);
  const items: Schemas['ProductAdmin'][] = [];
  for (const item of decoded)
    items.push(
      await catalog.createProduct(tx, actor, {
        title: item.row.title,
        ...(item.row.shortDescription ? { shortDescription: item.row.shortDescription } : {}),
        ...(item.row.brandId ? { brandId: item.row.brandId } : {}),
        categoryIds: item.row.categoryIds,
        ...(item.row.primaryCategoryId ? { primaryCategoryId: item.row.primaryCategoryId } : {}),
        saleChannelMode: item.row.saleChannelMode,
        // This import format has no canonical route/slug column. Keep imported records
        // inactive until an operator assigns a route, so active always means discoverable.
        active: false,
      }),
    );
  await audit(
    tx,
    actor,
    'catalog.product.import',
    'ProductImport',
    actor.operationId,
    ['products'],
    reason,
  );
  return { count: items.length, items };
}
