import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearedWishlistCookie,
  tokenFromCookie,
  wishlistCookie,
  wishlistCookieName,
} from '../../modules/wishlist/application.js';

await test('wishlist cookie is host-prefixed on HTTPS and local-safe on HTTP', () => {
  assert.equal(wishlistCookieName('https://daromarket.test'), '__Host-daromarket_wishlist');
  assert.equal(wishlistCookieName('http://127.0.0.1:3000'), 'dm_wishlist');

  const token = 'a'.repeat(43);
  const secure = wishlistCookie(token, 'https://daromarket.test');
  assert.match(secure, /^__Host-daromarket_wishlist=/);
  assert.match(secure, /HttpOnly/);
  assert.match(secure, /SameSite=Lax/);
  assert.match(secure, /Secure/);
  assert.equal(
    tokenFromCookie('__Host-daromarket_wishlist=' + token, 'https://daromarket.test'),
    token,
  );
  assert.equal(
    tokenFromCookie(
      '__Host-daromarket_wishlist=' + token + '; __Host-daromarket_wishlist=' + token,
      'https://daromarket.test',
    ),
    null,
  );
  assert.match(clearedWishlistCookie('https://daromarket.test'), /Max-Age=0/);
});

await test('wishlist cookie rejects malformed or wrong-owner tokens', () => {
  assert.equal(tokenFromCookie('dm_wishlist=short', 'http://127.0.0.1:3000'), null);
  assert.equal(
    tokenFromCookie('__Host-daromarket_wishlist=' + 'a'.repeat(43), 'http://127.0.0.1:3000'),
    null,
  );
});
