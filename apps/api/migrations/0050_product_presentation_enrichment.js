import { sql } from 'kysely';

const definitions = [
  ['tag', 'oral-care', 'مراقبت دهان و دندان', 'brush', 'none', 120],
  ['tag', 'disinfectant', 'ضدعفونی‌کننده', 'spray-can', 'none', 130],
  ['tag', 'medical-device', 'تجهیزات پزشکی', 'briefcase-medical', 'none', 140],
  ['tag', 'wound-care', 'مراقبت از زخم', 'bandage', 'none', 150],
  ['tag', 'body-care', 'مراقبت بدن', 'bath', 'none', 160],
  ['tag', 'alcohol-free', 'فاقد الکل', 'shield-x', 'none', 170],
  ['tag', 'gluten-free', 'فاقد گلوتن', 'wheat-off', 'none', 180],
  ['tag', 'sugar-free', 'فاقد قند', 'circle-check', 'none', 190],
  ['tag', 'vegan', 'وگان', 'vegan', 'none', 200],
  ['tag', 'moisturizing', 'مرطوب‌کننده', 'droplets', 'none', 210],
  ['tag', 'hair-strengthening', 'تقویت مو', 'waves', 'none', 220],
  ['tag', 'oily-skin', 'مناسب پوست چرب', 'droplet', 'none', 230],
  ['tag', 'dry-skin', 'مناسب پوست خشک', 'droplets', 'none', 240],
  ['tag', 'acne-care', 'مراقبت پوست مستعد جوش', 'shield-check', 'none', 250],
  ['tag', 'brightening', 'روشن‌کننده', 'sparkles', 'none', 260],
  ['tag', 'anti-aging', 'مراقبت ضدچروک', 'clock', 'none', 270],
  ['tag', 'women-care', 'مناسب بانوان', 'venus', 'none', 280],
  ['tag', 'men-care', 'مناسب آقایان', 'mars', 'none', 290],
  ['tag', 'senior-care', 'مناسب سالمندان', 'person-standing', 'none', 300],
  ['tag', 'probiotic', 'پروبیوتیک', 'pill-bottle', 'none', 310],
  ['tag', 'immune-support', 'حمایت از سیستم ایمنی', 'shield-plus', 'none', 320],
  ['tag', 'bone-joint-care', 'حمایت از استخوان و مفاصل', 'bone', 'none', 330],
  ['tag', 'iron-supplement', 'مکمل آهن', 'droplet', 'none', 340],
  ['tag', 'calcium-supplement', 'مکمل کلسیم', 'bone', 'none', 350],
  ['tag', 'vitamin-d', 'ویتامین D', 'sun', 'none', 360],
  ['tag', 'magnesium', 'منیزیم', 'activity', 'none', 370],
  ['tag', 'zinc', 'زینک', 'atom', 'none', 380],
  ['tag', 'omega-3', 'امگا ۳', 'heart', 'none', 390],
  ['tag', 'multivitamin', 'مولتی‌ویتامین', 'pill-bottle', 'none', 400],
  ['tag', 'sports-protein', 'پروتئین ورزشی', 'biceps-flexed', 'none', 410],
  ['tag', 'creatine', 'کراتین', 'dumbbell', 'none', 420],
  ['tag', 'bcaa', 'BCAA', 'biceps-flexed', 'none', 430],
  ['tag', 'gainer', 'گینر', 'dumbbell', 'none', 440],
  ['tag', 'digestive-care', 'مراقبت گوارش', 'activity', 'none', 450],
  ['tag', 'eye-care', 'مراقبت چشم', 'eye', 'none', 460],
  ['tag', 'intimate-care', 'مراقبت ناحیه تناسلی', 'hand-heart', 'none', 470],
  ['tag', 'foot-care', 'مراقبت پا', 'footprints', 'none', 480],
  ['fact', 'dosage', 'مقدار مصرف', 'pill', 'text', 130],
  ['fact', 'usage-method', 'نحوه مصرف', 'pill-bottle', 'text', 140],
  ['fact', 'storage-condition', 'شرایط نگهداری', 'thermometer', 'text', 150],
  ['fact', 'health-monitoring', 'کاربرد پایش', 'scan-heart', 'text', 160],
  ['fact', 'target-gender', 'جنسیت مصرف', 'person-standing', 'text', 170],
  ['fact', 'usage-area', 'محل مصرف', 'hand', 'text', 180],
  ['fact', 'flavor', 'طعم', 'apple', 'text', 190],
  ['fact', 'color', 'رنگ', 'sparkles', 'text', 200],
];

function id(index) {
  return '00000000-0000-4000-9000-' + String(index + 1).padStart(12, '0');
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
      'CREATE TABLE product_presentation_enrichment_evidence (' +
        'id uuid PRIMARY KEY,' +
        'product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,' +
        'definition_id uuid NOT NULL REFERENCES product_presentation_definition(id) ON DELETE CASCADE,' +
        "kind text NOT NULL CHECK(kind IN ('tag','fact','marketing_label'))," +
        'value_text text,' +
        "source_kind text NOT NULL CHECK(source_kind IN ('local_catalog','daromarket_web','daromarket_web_rank','daromarket_web_featured'))," +
        'source_ref text,' +
        'evidence_text text NOT NULL CHECK(length(evidence_text) BETWEEN 1 AND 2000),' +
        'confidence numeric(4,3) NOT NULL CHECK(confidence>=0 AND confidence<=1),' +
        'generator_version text NOT NULL CHECK(length(generator_version) BETWEEN 1 AND 64),' +
        'observed_at timestamptz,' +
        'created_at timestamptz NOT NULL DEFAULT now(),' +
        'updated_at timestamptz NOT NULL DEFAULT now(),' +
        'UNIQUE(product_id,definition_id)' +
        ');' +
        'CREATE INDEX product_presentation_enrichment_product ON product_presentation_enrichment_evidence(product_id,kind,definition_id);' +
        'CREATE INDEX product_presentation_enrichment_definition ON product_presentation_enrichment_evidence(definition_id,product_id);',
    )
    .execute(db);

  const current = await sql.raw('select current_user as name').execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql
    .raw(
      'GRANT SELECT,INSERT,UPDATE,DELETE ON product_presentation_enrichment_evidence TO ' + runtime,
    )
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS product_presentation_enrichment_evidence;').execute(db);
}
