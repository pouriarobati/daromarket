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
};
const server = createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  request.resume();
  void (async () => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405);
      response.end();
      return;
    }
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      // Foundation only: the static server proxies the two public health reads, never arbitrary paths.
      if (!['/api/v1/health/live', '/api/v1/health/ready'].includes(url.pathname) || url.search) {
        response.writeHead(404);
        response.end();
        return;
      }
      const result = await fetch(new URL(url.pathname, api), {
        signal: AbortSignal.timeout(3000),
        redirect: 'error',
      });
      response.writeHead(result.status, {
        'content-type': result.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      });
      response.end(await result.text());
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
