import { createServer } from 'node:http';
import { spawnCommand, completion, root } from './process.mjs';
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
const child = spawnCommand(
  process.execPath,
  ['apps/storefront/.next/standalone/apps/storefront/server.js'],
  { cwd: root, env: { ...process.env, PORT: String(internalPort), HOSTNAME: '127.0.0.1' } },
);
const server = createServer((request, response) => {
  request.resume();
  void (async () => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405);
      response.end();
      return;
    }
    const path = request.url ?? '/';
    if (!path.startsWith('/') || path.startsWith('//')) {
      response.writeHead(400);
      response.end();
      return;
    }
    const headers = {};
    for (const name of [
      'accept',
      'accept-language',
      'user-agent',
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-url',
    ])
      if (typeof request.headers[name] === 'string') headers[name] = request.headers[name];
    const upstream = await fetch('http://127.0.0.1:' + internalPort + path, {
      method: request.method,
      headers,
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
        ].includes(key)
      )
        outgoing[key] = value;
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
      '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>سرویس در دسترس نیست</title></head><body><main><h1>سرویس موقتاً در دسترس نیست</h1><p>لطفاً دوباره تلاش کنید.</p></main></body></html>',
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
