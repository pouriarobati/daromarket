import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  parsePriceInput,
  roundConsumerPrice,
  normalizePaidPrice,
  money,
  formatToman,
  type PriceInput,
} from '../../modules/pricing/money.js';
import {
  passwordVerifier,
  verifyPassword,
  totp,
  verifyTotp,
  encrypt,
  decrypt,
} from '../../modules/identity/crypto.js';
import {
  foldPersianForSearch,
  productTokenPrefixQuery,
  normalizePersian,
  typoToleranceProfile,
} from '../../modules/search/application.js';
import { normalizeRoute, productSlugFromTitle } from '../../modules/seo/application.js';
import { detectImage } from '../../modules/media/application.js';
import { cartCookie, cartCookieName, tokenFromCookie } from '../../modules/cart/application.js';
import {
  customerSessionCookieName,
  sessionCookie,
  sessionTokenFromCookie,
} from '../../modules/customer-auth/application.js';
import { validateInternalTargetPath } from '../../modules/merchandising/application.js';
await test('M35-01–19 exact Money vectors and strict input boundary', () => {
  const parsed = parsePriceInput({ amount: '1', unit: 'toman' });
  assert.equal(parsed.numerator / parsed.denominator, 10n);
  const decimal = parsePriceInput({ amount: '123.4', unit: 'toman' });
  assert.equal(decimal.numerator / decimal.denominator, 1234n);
  assert.equal(formatToman(money(1234n)), '123.4');
  assert.equal(normalizePaidPrice({ amount: '100', unit: 'toman' }).minor, '1000');
  for (const [input, output] of [
    ['14.999999', '10'],
    ['15', '20'],
    ['15.000001', '20'],
    ['24.999999', '20'],
    ['25', '30'],
    ['4.999999', '0'],
    ['5', '10'],
  ])
    assert.equal(
      roundConsumerPrice(parsePriceInput({ amount: input!, unit: 'irr' })).toString(),
      output,
    );
  assert.throws(() => normalizePaidPrice({ amount: '4.999999', unit: 'irr' }));
  assert.equal(normalizePaidPrice({ amount: '10.5', unit: 'toman' }).minor, '110');
  assert.equal(roundConsumerPrice({ numerator: -15n, denominator: 1n }), -20n);
  assert.throws(() => parsePriceInput({ amount: '-15', unit: 'irr' }));
  assert.equal(roundConsumerPrice({ numerator: 149n + 2n, denominator: 10n }), 20n);
  const original = money(1000n);
  assert.equal(formatToman(original), '100');
  assert.equal(formatToman(original), '100');
  assert.equal(original.minor, '1000');
  assert.equal(BigInt(normalizePaidPrice({ amount: '105', unit: 'irr' }).minor) * 3n, 330n);
  for (const input of [
    { amount: '1' },
    { amount: '1', unit: 'USD' },
    { amount: 1, unit: 'irr' },
    ...['1e3', '1,000', '01', '1.', '-0', '+1', '1.0000001', ' 1'].map((amount) => ({
      amount,
      unit: 'irr',
    })),
  ])
    assert.throws(() => parsePriceInput(input as PriceInput));
  assert.throws(() => normalizePaidPrice({ amount: (10n ** 38n - 1n).toString(), unit: 'irr' }));
  assert.throws(() => normalizePaidPrice({ amount: (10n ** 38n).toString(), unit: 'toman' }));
  const big = formatToman(money(90071992547409930n));
  assert.equal(big, '9007199254740993');
  assert.equal(parsePriceInput({ amount: big, unit: 'toman' }).numerator, 90071992547409930n);
});
await test('M35-20–23 future adapter scalar invariants, no payment adapter activated', () => {
  const exchange = (irr: bigint, unit: 'irr' | 'toman') => {
    if (unit === 'toman' && irr % 10n) throw new Error('Unrepresentable');
    return unit === 'irr' ? irr : irr / 10n;
  };
  assert.equal(exchange(1000n, 'toman'), 100n);
  assert.equal(exchange(1000n, 'irr'), 1000n);
  assert.equal(parsePriceInput({ amount: '100', unit: 'toman' }).numerator, 1000n);
  assert.notEqual(parsePriceInput({ amount: '1000', unit: 'toman' }).numerator, 1000n);
  assert.throws(() => exchange(1005n, 'toman'));
});
await test('Argon2id password profile, AEAD binding and RFC6238 replay protection', async () => {
  const password = randomBytes(32).toString('hex');
  const start = performance.now();
  const hash = await passwordVerifier(password);
  assert.ok(await verifyPassword(password, hash));
  assert.equal(await verifyPassword(password + 'x', hash), false);
  assert.ok(performance.now() - start < 10000);
  const seed = Buffer.from('12345678901234567890');
  assert.equal(totp(seed, 1n, 8), '94287082');
  assert.equal(totp(seed, 37037036n, 8), '07081804');
  const date = new Date(59000),
    code = totp(seed, 1n);
  assert.equal(verifyTotp(seed, code, date, null), 1n);
  assert.equal(verifyTotp(seed, code, date, '1'), null);
  const key = randomBytes(32),
    encrypted = encrypt(key, 'a', seed);
  assert.deepEqual(decrypt(key, 'a', encrypted), seed);
  assert.throws(() => decrypt(key, 'b', encrypted));
  assert.throws(() => decrypt(key, 'a', encrypted.subarray(0, 27)), /ValidationError/);
  encrypted[encrypted.length - 1] = encrypted[encrypted.length - 1]! ^ 1;
  assert.throws(() => decrypt(key, 'a', encrypted));
});
await test('public session cookies use host prefixes on HTTPS and reject duplicate cookies', () => {
  const token = 'a'.repeat(43);
  const productionOrigin = 'https://www.daromarket.test';
  const localOrigin = 'http://localhost:3000';
  assert.equal(customerSessionCookieName(productionOrigin), '__Host-daromarket_customer');
  assert.equal(cartCookieName(productionOrigin), '__Host-daromarket_cart');
  assert.match(sessionCookie(token, productionOrigin), /^__Host-daromarket_customer=.*; Secure$/);
  assert.match(cartCookie(token, productionOrigin), /^__Host-daromarket_cart=.*; Secure$/);
  assert.equal(
    sessionTokenFromCookie('__Host-daromarket_customer=' + token, productionOrigin),
    token,
  );
  assert.equal(tokenFromCookie('__Host-daromarket_cart=' + token, productionOrigin), token);
  assert.equal(
    sessionTokenFromCookie(
      '__Host-daromarket_customer=' + token + '; __Host-daromarket_customer=' + token,
      productionOrigin,
    ),
    null,
  );
  assert.equal(
    tokenFromCookie(
      '__Host-daromarket_cart=' + token + '; __Host-daromarket_cart=' + token,
      productionOrigin,
    ),
    null,
  );
  assert.equal(customerSessionCookieName(localOrigin), 'daro_customer_session');
  assert.equal(cartCookieName(localOrigin), 'dm_cart');
  assert.doesNotMatch(sessionCookie(token, localOrigin), /; Secure/);
  assert.doesNotMatch(cartCookie(token, localOrigin), /; Secure/);
});
await test('merchandising link targets cannot escape the storefront origin', () => {
  for (const valid of ['/', '/product/example/', '/search?q=test', '/category/#items'])
    assert.doesNotThrow(() => validateInternalTargetPath(valid));
  for (const invalid of [
    '//evil.example/path',
    '/\\\\evil.example/path',
    'https://evil.example/path',
    'javascript:alert(1)',
    '/bad\u0000path',
  ])
    assert.throws(() => validateInternalTargetPath(invalid), /ValidationError/);
});
await test('Persian normalization, canonical path rejection and MIME spoofing', () => {
  assert.equal(normalizePersian('ي ك ۱۲٣ ABC').primary, 'ی ک 123 abc');
  assert.equal(normalizePersian('  ويتامين   ١٢۳  ').primary, 'ویتامین 123');
  assert.equal(normalizePersian('می\u200cشود').alternate, 'می شود');
  assert.equal(normalizePersian('می رود').alternate, 'می رود');
  assert.deepEqual(typoToleranceProfile('کرم'), {
    enabled: false,
    wordSimilarity: 1,
    wholeSimilarity: 1,
  });
  assert.deepEqual(typoToleranceProfile('سینره'), {
    enabled: true,
    wordSimilarity: 0.68,
    wholeSimilarity: 0.24,
  });
  assert.deepEqual(typoToleranceProfile('پروتیین'), {
    enabled: true,
    wordSimilarity: 0.5,
    wholeSimilarity: 0.16,
  });
  assert.deepEqual(typoToleranceProfile('مرطوب کننده'), {
    enabled: true,
    wordSimilarity: 0.46,
    wholeSimilarity: 0.14,
  });
  assert.equal(normalizePersian('ا\u0653').primary, 'آ');
  assert.notEqual(normalizePersian('آ').primary, normalizePersian('ا').primary);
  assert.equal(foldPersianForSearch('اهن'), foldPersianForSearch('آهن'));

  assert.equal(productTokenPrefixQuery('اه'), 'اه:*');
  assert.equal(productTokenPrefixQuery('آهن'), 'اهن:*');
  assert.equal(productTokenPrefixQuery('قرص آه'), 'قرص & اه:*');
  assert.equal(productTokenPrefixQuery('آ'), null);
  assert.equal(productTokenPrefixQuery('اه:*'), null);
  assert.equal(productTokenPrefixQuery('اه | دارو'), null);
  assert.equal(productTokenPrefixQuery('اه & ! دارو'), null);
  assert.equal(productTokenPrefixQuery('aa '.repeat(7).trim()), null);
  assert.equal(foldPersianForSearch('قران'), foldPersianForSearch('قرآن'));
  assert.equal(foldPersianForSearch('أهن'), foldPersianForSearch('إهن'));
  assert.equal(foldPersianForSearch('قُرص ١٢'), 'قرص 12');
  assert.equal(foldPersianForSearch('كريم'), foldPersianForSearch('کریم'));
  assert.notEqual(foldPersianForSearch('اهن'), foldPersianForSearch('روی'));

  assert.throws(() => normalizePersian('bad\u202etest'), /ValidationError/);
  assert.throws(() => normalizePersian('bad\u0000test'), /ValidationError/);
  assert.equal(
    productSlugFromTitle('  کرم ضد آفتاب بی‌رنگ SPF ۵۰  '),
    'کرم-ضد-آفتاب-بی-رنگ-spf-50',
  );
  assert.equal(productSlugFromTitle('ويتامين C + Zinc'), 'ویتامین-c-zinc');
  assert.equal(productSlugFromTitle('🎯'), 'product');
  assert.equal(normalizeRoute('/product/کالا'), '/product/%DA%A9%D8%A7%D9%84%D8%A7/');
  for (const path of [
    'https://outside.invalid/',
    '/product/a%2fb/',
    '/product/../',
    '/product/a?x=y',
    '/product/a#b',
  ])
    assert.throws(() => normalizeRoute(path));
  assert.throws(() => detectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')));
});
