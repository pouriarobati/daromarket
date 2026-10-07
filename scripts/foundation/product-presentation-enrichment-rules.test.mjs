import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebIndexes,
  classifyProduct,
  jsonStructurallyEqual,
  matchWebProduct,
  normalizeText,
} from './product-presentation-enrichment-rules.mjs';

function local(overrides = {}) {
  return {
    title: 'کپسول بایو فم تک ژن فارما',
    short_description:
      'نوع محصول : کپسول\nتعداد در بسته : 30 عدد\nجنسیت مصرف : بانوان\nگروه : پروبیوتیک',
    body_document: null,
    category_name: 'مکمل های رژیمی و غذایی',
    brand_name: 'تک ژن فارما',
    ...overrides,
  };
}

await test('structured catalog fields become bounded facts and high-signal tags', () => {
  const result = classifyProduct(local(), null);
  assert.ok(result.tags.some((item) => item.code === 'probiotic'));
  assert.ok(result.tags.some((item) => item.code === 'women-care'));
  assert.ok(result.facts.some((item) => item.code === 'product-form' && item.value === 'کپسول'));
  assert.ok(result.facts.some((item) => item.code === 'pack-count' && item.value.includes('30')));
});

await test('domain-specific supplement tags use title/category/group evidence', () => {
  const result = classifyProduct(
    local({
      title: 'قرص ال آرژنین 1000 میلی گرم هلث اید',
      short_description: 'نوع محصول : قرص\nگروه : آمینو',
      category_name: 'مکمل بدنسازی',
      brand_name: 'هلث اید',
    }),
    null,
  );
  assert.ok(result.tags.some((item) => item.code === 'l-arginine'));
  assert.ok(result.tags.some((item) => item.code === 'sports-nutrition'));
});

await test('web descriptions enrich evidence without inventing unrelated claims', () => {
  const result = classifyProduct(
    local({ title: 'قرص ویتامین C نمونه', short_description: 'نوع محصول : قرص' }),
    {
      name: 'قرص ویتامین C نمونه',
      short_description: '<p>حاوی ویتامین C و آنتی اکسیدان</p>',
      description: '',
      categories: [{ name: 'ویتامین C' }],
      tags: [],
      attributes: [],
      permalink: 'https://example.test/product',
    },
  );
  assert.ok(result.tags.some((item) => item.code === 'vitamin-c'));
  assert.ok(result.tags.some((item) => item.code === 'antioxidant'));
  assert.ok(!result.tags.some((item) => item.code === 'vitamin-d'));
});

await test('web matching prefers exact normalized titles and rejects weak ambiguity', () => {
  const products = [
    { id: 1, name: 'کپسول بایو فم تک ژن فارما' },
    { id: 2, name: 'کپسول بایو فلورا تک ژن فارما' },
  ];
  const indexes = buildWebIndexes(products);
  const exact = matchWebProduct('کپسول بایو فم تک ژن فارما', products, indexes);
  assert.equal(exact?.product.id, 1);
  assert.equal(exact?.method, 'strict');
  assert.equal(matchWebProduct('محصول کاملا متفاوت', products, indexes), null);

  const onlyBioFlora = [{ id: 2, name: 'کپسول بایو فلورا تک ژن فارما' }];
  assert.equal(
    matchWebProduct('کپسول بایو فم تک ژن فارما', onlyBioFlora, buildWebIndexes(onlyBioFlora)),
    null,
  );
});

await test('normalization handles Persian digits and Arabic/Persian character variants', () => {
  assert.equal(normalizeText('ويتامين D۳'), 'ویتامین d3');
});

await test('fallback form inference handles form words anywhere in sparse product titles', () => {
  const tablet = classifyProduct(
    local({
      title: 'پرفکتیل پلاتینوم ویتابیوتیکس (60عددقرص)',
      short_description: '',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.ok(tablet.facts.some((item) => item.code === 'product-form' && item.value === 'قرص'));

  const device = classifyProduct(
    local({
      title: 'دستگاه تست قندخون آکیوچک اینستنت',
      short_description: 'استفاده آسان و دقت بالا',
      category_name: 'تجهیزات پزشکی',
    }),
    null,
  );
  assert.ok(device.facts.some((item) => item.code === 'product-form' && item.value === 'دستگاه'));
});

await test('domain aliases classify sparse legacy supplement names without generic-only fallback', () => {
  const osteoflex = classifyProduct(
    local({
      title: 'قرص استئوفلکس پلاس هلث اید 30 عددی',
      short_description: 'نوع محصول : قرص\nتعداد در بسته : 30 عدد',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.ok(osteoflex.tags.some((item) => item.code === 'bone-joint-care'));

  const vision = classifyProduct(
    local({
      title: 'آی ویت پلاس هلث اید 30 عددی',
      short_description: 'نوع محصول : کپسول\nتعداد در بسته : 30 عدد',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.ok(vision.tags.some((item) => item.code === 'eye-care'));

  const memory = classifyProduct(
    local({
      title: 'کپسول ممورال گل دارو 30 عدد',
      short_description: 'نوع محصول : کپسول\nتعداد در بسته : 30 عدد',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.ok(memory.tags.some((item) => item.code === 'memory-focus'));
});

await test('safe category fallback guarantees a bounded tag when no specialist claim is supported', () => {
  const supplement = classifyProduct(
    local({
      title: 'محصول مکمل نمونه',
      short_description: 'نوع محصول : قرص',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.equal(supplement.tags.at(-1)?.code, 'nutritional-supplement');
  assert.ok((supplement.tags.at(-1)?.confidence ?? 0) < 1);

  const generic = classifyProduct(
    local({
      title: 'محصول عمومی نمونه',
      short_description: '',
      category_name: '',
      brand_name: '',
    }),
    null,
  );
  assert.equal(generic.tags.at(-1)?.code, 'personal-care');
  assert.ok((generic.tags.at(-1)?.confidence ?? 0) <= 0.72);
});

await test('legacy spelling variants still map to specialist presentation tags', () => {
  const sunscreen = classifyProduct(
    local({
      title: 'کرم ضدافتاب فاقد چربی نمونه',
      short_description: '',
      category_name: 'بهداشتی',
    }),
    null,
  );
  assert.ok(sunscreen.tags.some((item) => item.code === 'sun-protection'));

  const iron = classifyProduct(
    local({
      title: 'قرص اکتی آیرون 30 عددی',
      short_description: '',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  assert.ok(iron.tags.some((item) => item.code === 'iron-supplement'));

  const cleanser = classifyProduct(
    local({
      title: 'ژل شستشوی صورت مخصوص پوستهای خشک و حساس',
      short_description: '',
      category_name: 'بهداشتی',
    }),
    null,
  );
  assert.ok(cleanser.tags.some((item) => item.code === 'skin-cleansing'));
  assert.ok(cleanser.tags.some((item) => item.code === 'dry-skin'));
  assert.ok(cleanser.tags.some((item) => item.code === 'sensitive-skin'));
});

await test('legacy product-name aliases avoid generic presentation fallbacks', () => {
  const protein = classifyProduct(
    local({ title: 'پودر ایزو وی کارن 912 گرم', category_name: 'بهداشتی' }),
    null,
  );
  assert.ok(protein.tags.some((item) => item.code === 'sports-protein'));

  const wound = classifyProduct(
    local({ title: 'ژل ترمیم کننده زخم رژواسیل 10 گرمی', category_name: 'بهداشتی' }),
    null,
  );
  assert.ok(wound.tags.some((item) => item.code === 'wound-care'));

  const pregnancy = classifyProduct(
    local({ title: 'سافت ژل پرگمام ویتالی تون 60 عددی', category_name: 'بهداشتی' }),
    null,
  );
  assert.ok(pregnancy.tags.some((item) => item.code === 'pregnancy-lactation'));

  const urinary = classifyProduct(
    local({ title: 'قرص سیستون هیمالیا 60 عددی', category_name: 'بهداشتی' }),
    null,
  );
  assert.ok(urinary.tags.some((item) => item.code === 'urinary-care'));

  const hair = classifyProduct(
    local({ title: 'محلول مو ماینوکسیدیل و کافئین لامینین', category_name: 'بهداشتی' }),
    null,
  );
  assert.ok(hair.tags.some((item) => item.code === 'hair-loss-care'));
});

await test('title-derived pack counts are normalized without trailing punctuation', () => {
  const result = classifyProduct(
    local({
      title: 'کپسول رجوا درمکس (30 عددی)',
      short_description: '',
      category_name: 'مکمل های رژیمی و غذایی',
    }),
    null,
  );
  const count = result.facts.find((item) => item.code === 'pack-count');
  assert.equal(count?.value, '30 عدد');
});

await test('specific hair tags suppress the generic hair-care chip', () => {
  const result = classifyProduct(
    local({
      title: 'کپسول نمونه پوست مو و ناخن',
      short_description: 'کمک به کاهش ریزش مو\nکمک به تقویت مو',
      category_name: 'مراقبت از مو',
    }),
    null,
  );
  assert.ok(result.tags.some((item) => item.code === 'hair-loss-care'));
  assert.ok(result.tags.some((item) => item.code === 'hair-strengthening'));
  assert.ok(!result.tags.some((item) => item.code === 'hair-care'));
});

await test('presentation JSON equality ignores object key ordering but preserves array ordering', () => {
  const stored = {
    tags: [{ value: null, label: 'آبرسان', iconKey: 'droplets', definitionId: 'tag-1' }],
    facts: [],
    labels: [],
  };
  const generated = {
    labels: [],
    facts: [],
    tags: [{ definitionId: 'tag-1', label: 'آبرسان', iconKey: 'droplets', value: null }],
  };
  assert.equal(jsonStructurallyEqual(stored, generated), true);
  assert.equal(jsonStructurallyEqual({ tags: ['a', 'b'] }, { tags: ['b', 'a'] }), false);
});
