import { hash, same } from '../modules/identity/crypto.js';
import { DomainError } from './domain-error.js';
export interface CursorPosition {
  id: string;
  sort: string;
}
export function cursorCodec(key: Buffer, scope: string) {
  return {
    encode(position: CursorPosition): string {
      const value = Buffer.from(
        JSON.stringify({ v: 1, scope, position, expires: Date.now() + 3600000 }),
      ).toString('base64url');
      return value + '.' + hash(key, 'cursor-v1', value).toString('base64url');
    },
    decode(token: unknown): CursorPosition | null {
      if (token === undefined) return null;
      if (typeof token !== 'string' || token.length > 2000)
        throw new DomainError('ValidationError');
      const [value, signature, ...rest] = token.split('.');
      if (
        !value ||
        !signature ||
        rest.length ||
        !same(hash(key, 'cursor-v1', value), Buffer.from(signature, 'base64url'))
      )
        throw new DomainError('ValidationError');
      let data: unknown;
      try {
        data = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
      } catch {
        throw new DomainError('ValidationError');
      }
      if (!data || typeof data !== 'object') throw new DomainError('ValidationError');
      const r = data as Record<string, unknown>,
        p = r['position'];
      if (
        r['v'] !== 1 ||
        r['scope'] !== scope ||
        typeof r['expires'] !== 'number' ||
        r['expires'] < Date.now() ||
        !p ||
        typeof p !== 'object' ||
        !('id' in p) ||
        typeof p.id !== 'string' ||
        !('sort' in p) ||
        typeof p.sort !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(p.id)
      )
        throw new DomainError('ValidationError');
      return { id: p.id, sort: p.sort };
    },
  };
}
