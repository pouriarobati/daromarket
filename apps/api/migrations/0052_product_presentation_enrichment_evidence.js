import { sql } from 'kysely';

const definitions = [
  ['tag', 'vitamin-c', 'ویتامین C', 'shield-plus', 'none', 490],
  ['tag', 'vitamin-e', 'ویتامین E', 'sparkles', 'none', 500],
  ['tag', 'b-complex', 'ویتامین‌های B کمپلکس', 'activity', 'none', 510],
  ['tag', 'biotin', 'بیوتین', 'waves', 'none', 520],
  ['tag', 'selenium', 'سلنیوم', 'atom', 'none', 530],
  ['tag', 'coq10', 'کوآنزیم Q10', 'heart-pulse', 'none', 540],
  ['tag', 'collagen', 'کلاژن', 'sparkles', 'none', 550],
  ['tag', 'l-carnitine', 'ال-کارنیتین', 'flame', 'none', 560],
  ['tag', 'l-arginine', 'ال-آرژینین', 'biceps-flexed', 'none', 570],
  ['tag', 'glutamine', 'گلوتامین', 'dumbbell', 'none', 580],
  ['tag', 'weight-management', 'مدیریت وزن', 'scale', 'none', 590],
  ['tag', 'appetite-support', 'کمک به اشتها', 'apple', 'none', 600],
  ['tag', 'liver-support', 'حمایت از کبد', 'leaf', 'none', 610],
  ['tag', 'cardiovascular-support', 'سلامت قلب و عروق', 'heart-pulse', 'none', 620],
  ['tag', 'prostate-support', 'حمایت از پروستات', 'mars', 'none', 630],
  ['tag', 'fertility-support', 'حمایت از باروری', 'heart-handshake', 'none', 640],
  ['tag', 'pregnancy-lactation', 'بارداری و شیردهی', 'baby', 'none', 650],
  ['tag', 'sleep-support', 'کمک به خواب', 'moon', 'none', 660],
  ['tag', 'respiratory-care', 'مراقبت تنفسی', 'wind', 'none', 670],
  ['tag', 'memory-focus', 'حافظه و تمرکز', 'brain', 'none', 680],
  ['tag', 'skin-hair-nail-support', 'پوست، مو و ناخن', 'sparkles', 'none', 690],
  ['tag', 'pain-inflammation', 'درد و التهاب', 'activity', 'none', 700],
  ['tag', 'blood-sugar-support', 'حمایت از کنترل قند خون', 'test-tube', 'none', 710],
  ['tag', 'antioxidant', 'آنتی‌اکسیدان', 'shield-check', 'none', 720],
  ['tag', 'sexual-wellness', 'سلامت جنسی', 'heart-handshake', 'none', 730],
  ['marketing_label', 'top-rated', 'امتیاز بالا', 'star', 'none', 80],
];

function id(index) {
  return '00000000-0000-4000-a000-' + String(index + 1).padStart(12, '0');
}

export async function up(db) {
  for (let index = 0; index < definitions.length; index += 1) {
    const [kind, code, name, iconKey, valueMode, position] = definitions[index];
    await db
      .insertInto('product_presentation_definition')
      .values({
        id: id(index),
        kind,
        code,
        name,
        icon_key: iconKey,
        value_mode: valueMode,
        status: 'active',
        position,
      })
      .onConflict((conflict) => conflict.columns(['kind', 'code']).doNothing())
      .execute();
  }

  await sql
    .raw(
      `
ALTER TABLE product_presentation_enrichment_evidence
  DROP CONSTRAINT product_presentation_enrichment_evidence_source_kind_check;
ALTER TABLE product_presentation_enrichment_evidence
  ADD CONSTRAINT product_presentation_enrichment_evidence_source_kind_check
  CHECK(source_kind IN (
    'local_catalog',
    'daromarket_web',
    'daromarket_web_rank',
    'daromarket_web_featured',
    'external_web'
  ));
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DELETE FROM product_presentation_enrichment_evidence WHERE source_kind='external_web';
ALTER TABLE product_presentation_enrichment_evidence
  DROP CONSTRAINT product_presentation_enrichment_evidence_source_kind_check;
ALTER TABLE product_presentation_enrichment_evidence
  ADD CONSTRAINT product_presentation_enrichment_evidence_source_kind_check
  CHECK(source_kind IN (
    'local_catalog',
    'daromarket_web',
    'daromarket_web_rank',
    'daromarket_web_featured'
  ));
`,
    )
    .execute(db);

  for (const [index] of definitions.entries())
    await db.deleteFrom('product_presentation_definition').where('id', '=', id(index)).execute();
}
