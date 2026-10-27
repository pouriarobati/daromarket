import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResponsiveMedia } from '../src/ui/ResponsiveMedia.js';

await test('mobile banner artwork supplies a distinct responsive source without changing desktop fallback', () => {
  const desktop = {
    assetId: 'desktop-banner',
    manifestVersion: '1',
    alt: 'desktop banner',
    derivatives: [
      {
        profile: 'home-wide-webp-960',
        width: 960,
        height: 240,
        mimeType: 'image/webp' as const,
        url: 'https://media.example.test/desktop.webp',
      },
      {
        profile: 'home-wide-jpeg-960',
        width: 960,
        height: 240,
        mimeType: 'image/jpeg' as const,
        url: 'https://media.example.test/desktop.jpg',
      },
    ],
  };
  const mobile = {
    assetId: 'mobile-banner',
    manifestVersion: '2',
    alt: 'mobile banner',
    derivatives: [
      {
        profile: 'home-wide-webp-640',
        width: 640,
        height: 640,
        mimeType: 'image/webp' as const,
        url: 'https://media.example.test/mobile.webp',
      },
      {
        profile: 'home-wide-jpeg-640',
        width: 640,
        height: 640,
        mimeType: 'image/jpeg' as const,
        url: 'https://media.example.test/mobile.jpg',
      },
    ],
  };
  const html = renderToStaticMarkup(
    createElement(ResponsiveMedia, {
      sizes: '100vw',
      media: desktop,
      mobileMedia: mobile,
      primary: true,
    }),
  );
  assert.match(html, /media="\(max-width: 767px\)"[^>]*mobile.webp/);
  assert.match(html, /media="\(max-width: 767px\)"[^>]*mobile.jpg/);
  assert.match(html, /src="https:\/\/media.example.test\/desktop.jpg"/);
  assert.match(html, /fetchPriority="high"/i);
  const fallback = renderToStaticMarkup(
    createElement(ResponsiveMedia, { sizes: '100vw', media: desktop }),
  );
  assert.doesNotMatch(fallback, /max-width: 767px/);
  assert.match(fallback, /desktop.jpg/);
});
