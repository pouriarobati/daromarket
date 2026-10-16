import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const standalone = process.env.DARO_ENV !== 'test' && process.platform !== 'win32';

const config: NextConfig = {
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  trailingSlash: true,
  // Next standalone packaging creates symlinks that require Windows Developer Mode/admin rights.
  // Windows builds use the supported `next start` production output and avoid symlink privileges.
  // Linux CI/container builds still create the standalone deployment artifact.
  ...(standalone ? { output: 'standalone' as const } : {}),
  outputFileTracingRoot: resolve(import.meta.dirname, '../..'),
  turbopack: { root: resolve(import.meta.dirname, '../..') },
  headers() {
    return Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), usb=()',
          },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      {
        // Checkout needs first-party GPS only after the shopper taps the optional
        // location button. Keep geolocation disabled on every other route.
        source: '/checkout/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self), usb=()',
          },
        ],
      },
    ]);
  },
};
export default config;
