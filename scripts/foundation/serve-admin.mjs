import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';
import { root, assertRuntime } from './process.mjs';
assertRuntime();
const directory = resolve(root, 'apps/admin/dist');
const api = new URL(process.env.DARO_API_ORIGIN ?? 'http://127.0.0.1:3100');
if (
  !['http:', 'https:'].includes(api.protocol) ||
  api.username ||
  api.password ||
  api.pathname !== '/' ||
  api.search ||
  api.hash
)
  throw new Error('Invalid Admin API origin');
const port = Number(process.env.DARO_ADMIN_PORT ?? '4173');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid Admin port');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const server = createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-DNS-Prefetch-Control', 'off');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  response.setHeader('Strict-Transport-Security', 'max-age=31536000');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
  );
  void (async () => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (
        !url.pathname.startsWith('/api/v1/admin/') &&
        !(
          request.method === 'GET' &&
          /^\/api\/v1\/media\/[a-f0-9-]{36}\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+$/.test(url.pathname)
        ) &&
        !['/api/v1/health/live', '/api/v1/health/ready'].includes(url.pathname)
      ) {
        response.writeHead(404);
        response.end();
        return;
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 10485760) {
          response.writeHead(413);
          response.end();
          return;
        }
        chunks.push(chunk);
      }
      const headers = {};
      for (const name of [
        'accept',
        'content-type',
        'cookie',
        'origin',
        'x-csrf-token',
        'idempotency-key',
        'if-match',
      ])
        if (typeof request.headers[name] === 'string') headers[name] = request.headers[name];
      const result = await fetch(new URL(url.pathname + url.search, api), {
        method: request.method,
        headers,
        ...(size ? { body: Buffer.concat(chunks) } : {}),
        signal: AbortSignal.timeout(30000),
        redirect: 'error',
      });
      const outgoing = {
        'content-type': result.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      };
      for (const name of [
        'etag',
        'x-owner-version',
        'x-request-id',
        'idempotency-replayed',
        'location',
        'retry-after',
      ])
        if (result.headers.has(name)) outgoing[name] = result.headers.get(name);
      const cookies = result.headers.getSetCookie();
      if (cookies.length) outgoing['set-cookie'] = cookies;
      response.writeHead(result.status, outgoing);
      response.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    request.resume();
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405);
      response.end();
      return;
    }
    const file = resolve(directory, '.' + decodeURIComponent(url.pathname));
    const rel = relative(directory, file);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      response.writeHead(404);
      response.end();
      return;
    }
    let selected = file;
    try {
      if (!(await stat(selected)).isFile()) selected = resolve(directory, 'index.html');
    } catch {
      selected = resolve(directory, 'index.html');
    }
    response.setHeader('Content-Type', mime[extname(selected)] ?? 'application/octet-stream');
    response.setHeader(
      'Cache-Control',
      selected.endsWith('index.html') ? 'no-store' : 'public, max-age=31536000, immutable',
    );
    response.end(request.method === 'HEAD' ? undefined : await readFile(selected));
  })().catch(() => {
    if (!response.headersSent)
      response.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end('{"status":"unavailable"}');
  });
});
server.requestTimeout = 10000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
server.listen(port, process.env.DARO_ADMIN_HOST ?? '127.0.0.1');
const close = () => {
  server.close();
  server.closeIdleConnections();
};
process.once('SIGTERM', close);
process.once('SIGINT', close);
