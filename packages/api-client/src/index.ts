import type { components } from '@daromarket/api-contracts';
export * from './commerce.js';
export type Health = components['schemas']['Health'];
export class ApiTransportError extends Error {
  constructor(readonly status: number) {
    super('The API request could not be completed.');
    this.name = 'ApiTransportError';
  }
}
export function createApiClient(origin: string, transport: typeof fetch = fetch) {
  const url = new URL(origin);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw new Error('Invalid API origin');
  async function readHealth(endpoint: 'live' | 'ready'): Promise<Health> {
    const response = await transport(new URL('/api/v1/health/' + endpoint, url), {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new ApiTransportError(response.status);
    const value: unknown = await response.json();
    if (
      !value ||
      typeof value !== 'object' ||
      !('status' in value) ||
      value.status !== 'ok' ||
      Object.keys(value).length !== 1
    )
      throw new ApiTransportError(502);
    return { status: 'ok' };
  }
  return { getLiveness: () => readHealth('live'), getReadiness: () => readHealth('ready') };
}
