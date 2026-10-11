import test from 'node:test';
import assert from 'node:assert/strict';
import { remapHtml, guardLocal } from './import-wordpress-blog.mjs';

test('WordPress rich HTML remains semantic; source image URLs become local media URLs', () => {
  const url = 'https://daromarket.com/wp-content/uploads/2026/10/کلاژن.jpg';
  const encoded = new URL(url).href;
  const asset = { id: '11111111-1111-5111-8111-111111111111', profile: 'jpeg-600' };
  const markup =
    '<h2>فواید</h2><p>این یک متن <strong>مهم</strong> است.</p><img src="' +
    url +
    '" alt="کلاژن"><table><tr><td>مقدار</td></tr></table>';
  const result = remapHtml(markup, new Map([[encoded, asset]]));
  assert.match(result, /<h2>فواید<\/h2>/);
  assert.match(result, /<strong>مهم<\/strong>/);
  assert.match(result, /<table>/);
  assert.match(
    result,
    /__daromarket_blog_asset__\/11111111-1111-5111-8111-111111111111\/1\/jpeg-600/,
  );
  assert.doesNotMatch(result, /daromarket\.com\/wp-content/);
});

test('Untrusted WordPress HTML cannot inject script or event handlers', () => {
  const body = remapHtml(
    '<p onclick="alert(1)">test<script>alert(2)</script></p><img src="javascript:alert(3)" onerror="alert(4)">',
    new Map(),
  );
  assert.doesNotMatch(body, /<script|onclick|onerror|javascript:/i);
  assert.match(body, /<p>test<\/p>/);
});

test('Woodmart lazy-loaded image uses the real image rather than the placeholder', () => {
  const source = 'https://daromarket.com/wp-content/uploads/2021/05/مثال.jpg';
  const asset = { id: '11111111-1111-5111-8111-111111111111', profile: 'jpeg-750' };
  const html =
    '<figure><img src="https://daromarket.com/wp-content/themes/woodmart/images/lazy.svg" data-src="' +
    source +
    '" data-srcset="' +
    source +
    ' 750w" alt="تست" /></figure>';
  const output = remapHtml(html, new Map([[new URL(source).href, asset]]));
  assert.match(
    output,
    /src="\/__daromarket_blog_asset__\/11111111-1111-5111-8111-111111111111\/1\/jpeg-750"/,
  );
  assert.doesNotMatch(output, /lazy\.svg|data-src|srcset="https:/);
});

test('Untrusted lazy source cannot become an executable image URL', () => {
  const output = remapHtml(
    '<img src="https://example.test/placeholder.svg" data-src="javascript:alert(1)" onerror="alert(2)">',
    new Map(),
  );
  assert.doesNotMatch(output, /javascript:|onerror|data-src/i);
});

test('Absolute media URLs win over same-path assets on other hosts', () => {
  const path = '/wp-content/uploads/2021/05/vitamin-c.jpg';
  const daromarket = 'https://daromarket.com' + path;
  const magazine = 'https://seebmagazine.com' + path;
  const localAsset = { id: '11111111-1111-5111-8111-111111111111', profile: 'jpeg-750' };
  const recoveredAsset = { id: '22222222-2222-5222-8222-222222222222', profile: 'jpeg-750' };
  const html =
    '<img src="https://daromarket.com/wp-content/themes/woodmart/images/lazy.svg" data-src="' +
    magazine +
    '" alt="vitamin C">';
  const output = remapHtml(
    html,
    new Map([
      [daromarket, localAsset],
      [magazine, recoveredAsset],
    ]),
  );
  assert.match(
    output,
    /src="\/__daromarket_blog_asset__\/22222222-2222-5222-8222-222222222222\/1\/jpeg-750"/,
  );
  assert.doesNotMatch(output, /seebmagazine\.com|11111111-1111-5111-8111-111111111111/);
});

test('WordPress import refuses any production or remote storage and database target', () => {
  const safe = {
    DARO_ENV: 'development',
    DARO_DB_URL: 'postgres://user:password@127.0.0.1:57542/daromarket',
    DARO_S3_ENDPOINT: 'http://127.0.0.1:54900',
  };
  assert.doesNotThrow(() => guardLocal(safe));
  assert.throws(() => guardLocal({ ...safe, DARO_ENV: 'production' }));
  assert.throws(() => guardLocal({ ...safe, DARO_ENV: 'staging' }));
  assert.throws(() => guardLocal({ ...safe, DARO_DB_URL: 'postgres://db.example.net/daromarket' }));
  assert.throws(() =>
    guardLocal({ ...safe, DARO_S3_ENDPOINT: 'https://s3.production.example.net' }),
  );
  assert.throws(() => guardLocal({ ...safe, DARO_S3_ENDPOINT: 'https://daromarket.com' }));
  assert.throws(() => guardLocal({ ...safe, DARO_S3_ENDPOINT: 'http://192.168.1.10:9000' }));
});

test('longer WordPress filename variants do not inherit shorter media marker suffixes', () => {
  const base = 'https://daromarket.com/wp-content/uploads/2024/08/omega-3.jpg';
  const variant = base + '.2.jpg';
  const first = { id: '11111111-1111-5111-8111-111111111111', profile: 'jpeg-600' };
  const second = { id: '22222222-2222-5222-8222-222222222222', profile: 'jpeg-600' };
  const result = remapHtml(
    '<img src="' + variant + '"><img src="' + base + '">',
    new Map([
      [base, first],
      [variant, second],
    ]),
  );
  assert.match(
    result,
    /src="\/__daromarket_blog_asset__\/22222222-2222-5222-8222-222222222222\/1\/jpeg-600"/,
  );
  assert.match(
    result,
    /src="\/__daromarket_blog_asset__\/11111111-1111-5111-8111-111111111111\/1\/jpeg-600"/,
  );
  assert.doesNotMatch(result, /jpeg-600\.2\.jpg/);
});
