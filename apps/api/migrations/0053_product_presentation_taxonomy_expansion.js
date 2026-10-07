import { sql } from 'kysely';

const definitions = [
  ['tag', 'personal-care', 'مراقبت شخصی', 'hand-heart', 'none', 740],
  ['tag', 'skin-care', 'مراقبت پوست', 'shield', 'none', 750],
  ['tag', 'hair-care', 'مراقبت مو', 'waves', 'none', 760],
  ['tag', 'hair-conditioning', 'نرم‌کننده مو', 'waves', 'none', 770],
  ['tag', 'hair-repair', 'ترمیم و بازسازی مو', 'shield-check', 'none', 780],
  ['tag', 'anti-frizz', 'کنترل وز مو', 'wind', 'none', 790],
  ['tag', 'scalp-care', 'مراقبت پوست سر', 'waves', 'none', 800],
  ['tag', 'hair-color-care', 'مراقبت موی رنگ‌شده', 'sparkles', 'none', 810],
  ['tag', 'heat-protection', 'محافظت حرارتی مو', 'shield-check', 'none', 820],
  ['tag', 'skin-cleansing', 'پاکسازی پوست', 'droplets', 'none', 830],
  ['tag', 'exfoliating', 'لایه‌بردار', 'sparkles', 'none', 840],
  ['tag', 'soothing', 'تسکین‌دهنده', 'hand-heart', 'none', 850],
  ['tag', 'lip-care', 'مراقبت لب', 'smile', 'none', 860],
  ['tag', 'deodorant', 'کنترل تعریق و بوی بدن', 'shield-check', 'none', 870],
  ['tag', 'nasal-care', 'مراقبت بینی و سینوس', 'wind', 'none', 880],
  ['tag', 'beauty-care', 'زیبایی و آرایش', 'sparkles', 'none', 890],
  ['tag', 'nutritional-supplement', 'مکمل تغذیه‌ای', 'pill-bottle', 'none', 900],
  ['tag', 'fiber', 'فیبر غذایی', 'salad', 'none', 910],
  ['tag', 'enteral-nutrition', 'تغذیه تکمیلی', 'glass-water', 'none', 920],
  ['tag', 'vitamin-a', 'ویتامین A', 'eye', 'none', 930],
  ['tag', 'vitamin-b12', 'ویتامین B12', 'activity', 'none', 940],
  ['tag', 'vitamin-b6', 'ویتامین B6', 'activity', 'none', 950],
  ['tag', 'folic-acid', 'فولیک اسید', 'dna', 'none', 960],
  ['tag', 'chromium', 'کروم', 'atom', 'none', 970],
  ['tag', 'curcumin', 'کورکومین', 'leaf', 'none', 980],
  ['tag', 'royal-jelly', 'ژل رویال', 'sparkles', 'none', 990],
  ['tag', 'energy-support', 'انرژی و کاهش خستگی', 'zap', 'none', 1000],
  ['tag', 'stress-support', 'آرامش و مدیریت استرس', 'brain', 'none', 1010],
  ['tag', 'urinary-care', 'سلامت مجاری ادراری', 'droplet', 'none', 1020],
  ['tag', 'skin-repair', 'ترمیم‌کننده پوست', 'bandage', 'none', 1030],
];

function id(index) {
  return '00000000-0000-4000-b000-' + String(index + 1).padStart(12, '0');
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
      .onConflict((conflict) =>
        conflict.columns(['kind', 'code']).doUpdateSet({
          name,
          icon_key: iconKey,
          value_mode: valueMode,
          status: 'active',
          position,
        }),
      )
      .execute();
  }
}

export async function down(db) {
  for (const [index] of definitions.entries())
    await db.deleteFrom('product_presentation_definition').where('id', '=', id(index)).execute();
}
