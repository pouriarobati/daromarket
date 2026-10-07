import { sql } from 'kysely';

const seeds = [
  ['tag', 'sulfate-free', 'فاقد سولفات', 'flask-conical', 'none', 10],
  ['tag', 'paraben-free', 'فاقد پارابن', 'flask-conical', 'none', 20],
  ['tag', 'natural', 'گیاهی / طبیعی', 'leaf', 'none', 30],
  ['tag', 'hydrating', 'آبرسان', 'droplets', 'none', 40],
  ['tag', 'hair-loss-care', 'کمک به کاهش ریزش', 'waves', 'none', 50],
  ['tag', 'anti-dandruff', 'ضد شوره', 'shield-check', 'none', 60],
  ['tag', 'sun-protection', 'محافظت در برابر آفتاب', 'sun', 'none', 70],
  ['tag', 'sensitive-skin', 'مناسب پوست حساس', 'shield-check', 'none', 80],
  ['tag', 'baby-care', 'مناسب کودک', 'baby', 'none', 90],
  ['tag', 'sports-nutrition', 'تغذیه ورزشی', 'dumbbell', 'none', 100],
  ['tag', 'suitable-for', 'مناسب برای', 'circle-check', 'text', 110],
  ['fact', 'volume', 'حجم', 'ruler', 'text', 10],
  ['fact', 'weight', 'وزن', 'scale', 'text', 20],
  ['fact', 'pack-count', 'تعداد در بسته', 'package', 'text', 30],
  ['fact', 'suitable-for', 'مناسب برای', 'circle-check', 'text', 40],
  ['fact', 'origin-country', 'کشور سازنده', 'map-pin', 'text', 50],
  ['fact', 'product-form', 'فرم محصول', 'pill', 'text', 60],
  ['fact', 'skin-type', 'نوع پوست', 'shield', 'text', 70],
  ['fact', 'hair-type', 'نوع مو', 'waves', 'text', 80],
  ['fact', 'spf', 'SPF', 'sun', 'text', 90],
  ['fact', 'usage-time', 'زمان مصرف', 'clock', 'text', 100],
  ['fact', 'age-group', 'گروه سنی', 'calendar-days', 'text', 110],
  ['fact', 'temperature', 'شرایط دمایی', 'thermometer', 'text', 120],
  ['marketing_label', 'bestseller', 'پرفروش', 'flame', 'none', 10],
  ['marketing_label', 'new', 'جدید', 'sparkles', 'none', 20],
  ['marketing_label', 'recommended', 'پیشنهادی', 'badge-check', 'none', 30],
  ['marketing_label', 'daromarket-pick', 'منتخب دارومارکت', 'award', 'none', 40],
  ['marketing_label', 'popular', 'محبوب', 'trending-up', 'none', 50],
  ['marketing_label', 'special', 'ویژه', 'star', 'none', 60],
  ['marketing_label', 'premium', 'پریمیوم', 'gem', 'none', 70],
  ['tag', 'oral-care', 'مراقبت دهان و دندان', 'brush', 'none', 120],
  ['tag', 'disinfectant', 'ضدعفونی‌کننده', 'spray-can', 'none', 130],
  ['tag', 'medical-device', 'تجهیزات پزشکی', 'briefcase-medical', 'none', 140],
  ['tag', 'wound-care', 'مراقبت از زخم', 'bandage', 'none', 150],
  ['tag', 'body-care', 'مراقبت بدن', 'bath', 'none', 160],
  ['fact', 'dosage', 'مقدار مصرف', 'pill', 'text', 130],
  ['fact', 'usage-method', 'نحوه مصرف', 'pill-bottle', 'text', 140],
  ['fact', 'storage-condition', 'شرایط نگهداری', 'thermometer', 'text', 150],
  ['fact', 'health-monitoring', 'کاربرد پایش', 'scan-heart', 'text', 160],
];

const ids = seeds.map(
  (_, index) => '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
);

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE product_presentation_definition (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  kind text NOT NULL CHECK(kind IN ('tag','fact','marketing_label')),
  code text NOT NULL CHECK(code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 80),
  icon_key text NOT NULL,
  value_mode text NOT NULL CHECK(value_mode IN ('none','text')),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  position integer NOT NULL DEFAULT 0 CHECK(position>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  updated_by uuid REFERENCES identity_principal,
  UNIQUE(kind,code)
);
CREATE UNIQUE INDEX product_presentation_definition_kind_name_unique
  ON product_presentation_definition(kind,lower(name));
CREATE INDEX product_presentation_definition_list
  ON product_presentation_definition(kind,status,position,name,id);
`,
    )
    .execute(db);

  for (let index = 0; index < seeds.length; index += 1) {
    const [kind, code, name, iconKey, valueMode, position] = seeds[index];
    await sql`
      insert into product_presentation_definition(
        id,kind,code,name,icon_key,value_mode,status,position
      ) values(
        ${ids[index]},${kind},${code},${name},${iconKey},${valueMode},'active',${position}
      )
    `.execute(db);
  }

  await sql
    .raw(
      `
UPDATE product p
SET quick_view=jsonb_build_object(
  'tags',
    COALESCE((
      SELECT jsonb_agg(
        CASE
          WHEN jsonb_typeof(item)='string' THEN jsonb_build_object(
            'definitionId',NULL,
            'label',trim(both '"' from item::text),
            'iconKey','circle-check',
            'value',NULL
          )
          ELSE item
        END
      )
      FROM jsonb_array_elements(COALESCE(p.quick_view->'tags','[]'::jsonb)) item
    ),'[]'::jsonb),
  'facts',
    COALESCE((
      SELECT jsonb_agg(
        CASE
          WHEN item ? 'iconKey' THEN item
          ELSE item || jsonb_build_object(
            'definitionId',NULL,
            'iconKey',
              CASE item->>'label'
                WHEN 'حجم' THEN 'ruler'
                WHEN 'وزن' THEN 'scale'
                WHEN 'تعداد در بسته' THEN 'package'
                WHEN 'مناسب برای' THEN 'circle-check'
                WHEN 'کشور سازنده' THEN 'map-pin'
                WHEN 'نوع پوست' THEN 'shield'
                WHEN 'نوع مو' THEN 'waves'
                WHEN 'SPF' THEN 'sun'
                ELSE 'package'
              END
          )
        END
      )
      FROM jsonb_array_elements(COALESCE(p.quick_view->'facts','[]'::jsonb)) item
    ),'[]'::jsonb),
  'benefits',COALESCE(p.quick_view->'benefits','[]'::jsonb),
  'labels',
    COALESCE((
      SELECT jsonb_agg(
        CASE
          WHEN jsonb_typeof(item)='string' THEN jsonb_build_object(
            'definitionId',NULL,
            'label',trim(both '"' from item::text),
            'iconKey','badge-check',
            'value',NULL
          )
          ELSE item
        END
      )
      FROM jsonb_array_elements(COALESCE(p.quick_view->'labels','[]'::jsonb)) item
    ),'[]'::jsonb)
);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
UPDATE product p
SET quick_view=jsonb_build_object(
  'tags',COALESCE((
    SELECT jsonb_agg(COALESCE(NULLIF(item->>'value',''),item->>'label'))
    FROM jsonb_array_elements(COALESCE(p.quick_view->'tags','[]'::jsonb)) item
  ),'[]'::jsonb),
  'facts',COALESCE((
    SELECT jsonb_agg(jsonb_build_object('label',item->>'label','value',item->>'value'))
    FROM jsonb_array_elements(COALESCE(p.quick_view->'facts','[]'::jsonb)) item
  ),'[]'::jsonb),
  'benefits',COALESCE(p.quick_view->'benefits','[]'::jsonb),
  'labels',COALESCE((
    SELECT jsonb_agg(COALESCE(NULLIF(item->>'value',''),item->>'label'))
    FROM jsonb_array_elements(COALESCE(p.quick_view->'labels','[]'::jsonb)) item
  ),'[]'::jsonb)
);
DROP TABLE IF EXISTS product_presentation_definition;
`,
    )
    .execute(db);
}
