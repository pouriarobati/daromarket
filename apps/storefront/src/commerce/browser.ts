'use client';

import { createCommerceClient } from '@daromarket/api-client';

const browserTransport: typeof fetch = (input, init) => {
  const source =
    typeof input === 'string' || input instanceof URL
      ? input
      : input.url;
  const url = new URL(source, window.location.origin);
  if (url.origin === window.location.origin && url.pathname.startsWith('/api/v1/') && !url.pathname.endsWith('/'))
    url.pathname += '/';
  return fetch(url, init);
};

export function browserCommerceClient() {
  return createCommerceClient(window.location.origin, browserTransport);
}
