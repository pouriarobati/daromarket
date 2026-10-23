import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { spawnCommand, completion, root } from './process.mjs';
import { createNetworkResolver } from './proxy-network.mjs';
import { singleFlight } from './single-flight.mjs';
const clientNetwork = createNetworkResolver(process.env.DARO_STOREFRONT_TRUST_PROXY_CIDRS);
const port = Number(process.env.PORT ?? 3000),
  internalPort = Number(process.env.DARO_STOREFRONT_INTERNAL_PORT ?? 3002);
if (
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535 ||
  !Number.isInteger(internalPort) ||
  internalPort < 1024 ||
  internalPort > 65535 ||
  port === internalPort
)
  throw new Error('Invalid Storefront ports');
const standaloneServer = resolve(
  root,
  'apps/storefront/.next/standalone/apps/storefront/server.js',
);
const nextStartArgs = [
  createRequire(resolve(root, 'apps/storefront/package.json')).resolve('next/dist/bin/next'),
  'start',
  'apps/storefront',
  '--port',
  String(internalPort),
  '--hostname',
  '127.0.0.1',
];
const rendererArgs =
  process.env.DARO_ENV === 'test' || process.platform === 'win32'
    ? existsSync(standaloneServer)
      ? [standaloneServer]
      : nextStartArgs
    : existsSync(standaloneServer)
      ? [standaloneServer]
      : (() => {
          throw new Error('Storefront standalone renderer is missing');
        })();
const child = spawnCommand(process.execPath, rendererArgs, {
  cwd: root,
  env: { ...process.env, PORT: String(internalPort), HOSTNAME: '127.0.0.1' },
});
const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']);
const apiOrigin = process.env.DARO_API_ORIGIN ?? 'http://127.0.0.1:3100';
function requiresBackend(path) {
  const pathname = new URL(path, 'http://storefront.local').pathname;
  return (
    !pathname.startsWith('/_next/') &&
    !pathname.startsWith('/api/') &&
    pathname !== '/foundation' &&
    !pathname.startsWith('/foundation/')
  );
}
const assertBackendReady = singleFlight(async () => {
  const health = await fetch(new URL('/api/v1/health/ready', apiOrigin), {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(1500),
  });
  if (!health.ok) {
    await health.body?.cancel();
    throw new Error('Backend unavailable');
  }
  await health.body?.cancel();
});
const server = createServer((request, response) => {
  void (async () => {
    if (!allowedMethods.has(request.method)) {
      response.writeHead(405, { allow: [...allowedMethods].join(', ') });
      response.end();
      return;
    }
    const path = request.url ?? '/';
    if (!path.startsWith('/') || path.startsWith('//')) {
      response.writeHead(400);
      response.end();
      return;
    }
    if ((request.method === 'GET' || request.method === 'HEAD') && requiresBackend(path))
      await assertBackendReady();
    const headers = {};
    headers['x-forwarded-for'] = clientNetwork(
      request.socket.remoteAddress,
      request.headers['x-forwarded-for'],
    );
    for (const name of [
      'accept',
      'accept-language',
      'user-agent',
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-url',
      'content-type',
      'cookie',
      'if-match',
      'idempotency-key',
      'origin',
    ])
      if (typeof request.headers[name] === 'string') headers[name] = request.headers[name];
    let body;
    if (request.method === 'GET' || request.method === 'HEAD') request.resume();
    else {
      const chunks = [];
      let requestSize = 0;
      for await (const chunk of request) {
        requestSize += chunk.length;
        if (requestSize > 1024 * 1024) throw new Error('Request budget exceeded');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const upstream = await fetch('http://127.0.0.1:' + internalPort + path, {
      method: request.method,
      headers,
      ...(body !== undefined ? { body } : {}),
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
    if (upstream.status >= 500) {
      await upstream.body?.cancel();
      throw new Error('Render unavailable');
    }
    const outgoing = {};
    for (const [key, value] of upstream.headers)
      if (
        ![
          'connection',
          'transfer-encoding',
          'content-encoding',
          'content-length',
          'keep-alive',
          'set-cookie',
        ].includes(key)
      )
        outgoing[key] = value;
    const setCookies = upstream.headers.getSetCookie?.() ?? [];
    if (setCookies.length) outgoing['set-cookie'] = setCookies;
    const chunks = [];
    let size = 0;
    if (upstream.body)
      for await (const chunk of upstream.body) {
        size += chunk.length;
        if (size > 8 * 1024 * 1024) throw new Error('Response budget exceeded');
        chunks.push(chunk);
      }
    response.writeHead(upstream.status, outgoing);
    response.end(Buffer.concat(chunks));
  })().catch(() => {
    response.writeHead(503, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'retry-after': '30',
      'x-robots-tag': 'noindex,nofollow',
    });
    response.end(
      '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سرویس در دسترس نیست</title><style>body{margin:0;background:#f4f8f6;color:#183e32;font:1rem/1.9 Tahoma,sans-serif}main{max-width:34rem;margin:12vh auto;padding:2rem;border:1px solid #d6e3dc;border-radius:1rem;background:white}h1{font-size:1.5rem}a{display:inline-flex;padding:.6rem 1rem;margin:.5rem 0 .5rem 1rem;border-radius:.5rem;background:#176249;color:white;text-decoration:none;min-height:44px;box-sizing:border-box;align-items:center}@media(max-width:40rem){main{margin:8vh 1rem;padding:1.25rem}}</style></head><body><main><h1>سرویس موقتاً در دسترس نیست</h1><p>اتصال موقتاً برقرار نیست. لطفاً دوباره تلاش کنید.</p><a href="">تلاش دوباره</a><a href="/">صفحه اصلی</a></main></body></html>',
    );
  });
});
server.requestTimeout = 10000;
server.headersTimeout = 10000;
server.listen(port, process.env.HOSTNAME ?? '127.0.0.1');
let closing = false;
const close = () => {
  if (closing) return;
  closing = true;
  server.close();
  server.closeIdleConnections();
  child.kill('SIGTERM');
};
process.once('SIGINT', close);
process.once('SIGTERM', close);
await completion(child, 'Storefront renderer')
  .catch(() => {
    process.exitCode = 1;
  })
  .finally(close);
