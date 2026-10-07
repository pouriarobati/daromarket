import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebIndexes,
  classifyProduct,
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
