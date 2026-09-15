import type { operations } from '@daromarket/api-contracts';
import { operationRoutes } from './routes.generated.js';
export type { components, operations } from '@daromarket/api-contracts';
type JsonContent<T> = T extends { content: { 'application/json': infer R } } ? R : never;
type Responses<K extends keyof operations> = operations[K]['responses'];
export type OperationResult<K extends keyof operations> = JsonContent<
  Responses<K>[keyof Responses<K> & (200 | 201 | 202)]
>;
export type OperationBody<K extends keyof operations> = operations[K] extends {
  requestBody: { content: { 'application/json': infer R } };
}
  ? R
  : never;
export interface RequestOptions<K extends keyof operations> {
  params?: Record<string, string>;
  query?: Record<string, string | number>;
  body?: OperationBody<K>;
  version?: string;
  key?: string;
  signal?: AbortSignal;
}
export class CommerceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId: string,
    readonly meta: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'CommerceError';
  }
}
const routes = new Map<string, { method: string; path: string }>(Object.entries(operationRoutes));
export function createCommerceClient(origin: string, transport: typeof fetch = fetch) {
  const base = new URL(origin);
  if (
    !['https:', 'http:'].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.pathname !== '/' ||
    base.search ||
    base.hash
  )
    throw new Error('Invalid API origin');
  let csrf = '';
  async function response(result: Response) {
    if (!result.ok) {
      let problem: Record<string, unknown> = {};
      try {
        const v: unknown = await result.json();
        if (v && typeof v === 'object') problem = v as Record<string, unknown>;
      } catch {
        /* Safe unavailable response. */
      }
      throw new CommerceError(
        result.status,
        typeof problem['code'] === 'string' ? problem['code'] : 'ServiceUnavailable',
        result.headers.get('x-request-id') ?? '',
        problem['meta'] && typeof problem['meta'] === 'object'
          ? (problem['meta'] as Record<string, unknown>)
          : {},
      );
    }
    return result;
  }
  async function request<K extends keyof operations>(
    operation: K,
    options: RequestOptions<K> = {},
  ): Promise<{ body: OperationResult<K>; headers: Headers }> {
    const route = routes.get(operation);
    if (!route) throw new Error('Unknown operation');
    const path = route.path.replace(/\{([^}]+)\}/g, (_all, name: string) => {
      const v = options.params?.[name];
      if (!v) throw new Error('Missing route parameter');
      return encodeURIComponent(v);
    });
    const url = new URL(path, base);
    for (const [key, value] of Object.entries(options.query ?? {}))
      url.searchParams.set(key, String(value));
    const unsafe = route.method !== 'GET';
    const result = await response(
      await transport(url, {
        method: route.method,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: {
          accept: 'application/json',
          ...(unsafe
            ? {
                'content-type': 'application/json',
                'x-csrf-token': csrf,
                'idempotency-key': options.key ?? crypto.randomUUID(),
              }
            : {}),
          ...(options.version ? { 'if-match': '"v' + options.version + '"' } : {}),
        },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
        signal: options.signal ?? AbortSignal.timeout(15000),
      }),
    );
    return { body: (await result.json()) as OperationResult<K>, headers: result.headers };
  }
  return {
    request,
    async call<K extends keyof operations>(operation: K, options: RequestOptions<K> = {}) {
      return (await request(operation, options)).body;
    },
    async csrf() {
      const value = (await request('admin.identity.csrf')).body;
      csrf = value.csrfToken;
      return value;
    },
    async upload(path: string, file: Blob) {
      if (!/^\/api\/v1\/admin\/media\/[a-f0-9-]{36}\/source$/.test(path))
        throw new Error('Invalid upload route');
      const result = await response(
        await transport(new URL(path, base), {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'content-type': file.type, 'x-csrf-token': csrf },
          body: file,
          signal: AbortSignal.timeout(30000),
        }),
      );
      return (await result.json()) as import('@daromarket/api-contracts').components['schemas']['UploadReceipt'];
    },
  };
}
