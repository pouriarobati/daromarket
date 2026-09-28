import {
  argon2,
  randomBytes,
  createHmac,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} from 'node:crypto';
import { DomainError } from '../../foundation/domain-error.js';

const cost = { memory: 65536, passes: 3, parallelism: 4, tagLength: 32 } as const;
export const opaque = () => randomBytes(32).toString('base64url');
export function hash(key: Buffer, scope: string, value: string): Buffer {
  return createHmac('sha256', key).update(scope).update('\0').update(value).digest();
}
export function same(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}
export function encrypt(key: Buffer, scope: string, value: Buffer): Buffer {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(scope));
  const bytes = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), bytes]);
}
export function decrypt(key: Buffer, scope: string, value: Buffer): Buffer {
  if (value.length < 28) throw new DomainError('ValidationError');
  const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(Buffer.from(scope));
  cipher.setAuthTag(value.subarray(12, 28));
  return Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]);
}
function derive(password: string, nonce: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2('argon2id', { ...cost, message: password, nonce }, (error, value) => {
      if (error) reject(new Error('Password verification unavailable'));
      else resolve(value);
    });
  });
}
export async function passwordVerifier(password: string): Promise<Buffer> {
  if (password.length < 12 || password.length > 1024) throw new DomainError('ValidationError');
  const salt = randomBytes(16);
  const value = await derive(password, salt);
  return Buffer.from(
    '$argon2id$v=19$m=65536,t=3,p=4$' + salt.toString('base64') + '$' + value.toString('base64'),
  );
}
export async function verifyPassword(password: string, encoded: Buffer): Promise<boolean> {
  const parts = encoded.toString('utf8').split('$');
  if (
    parts.length !== 6 ||
    parts[1] !== 'argon2id' ||
    parts[2] !== 'v=19' ||
    parts[3] !== 'm=65536,t=3,p=4'
  )
    throw new Error('Unsupported verifier profile');
  return same(
    await derive(password, Buffer.from(parts[4]!, 'base64')),
    Buffer.from(parts[5]!, 'base64'),
  );
}
// RFC 4226 dynamic truncation / RFC 6238 SHA-1, 30-second, six-digit profile.
export function totp(seed: Buffer, counter: bigint, digits = 6): string {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', seed).update(bytes).digest();
  const offset = digest[digest.length - 1]! & 15;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, '0');
}
export function verifyTotp(
  seed: Buffer,
  code: string,
  time: Date,
  previous: string | null,
): bigint | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = BigInt(Math.floor(time.getTime() / 30000));
  let accepted: bigint | null = null;
  for (const counter of [current - 1n, current, current + 1n]) {
    const matches = same(Buffer.from(totp(seed, counter)), Buffer.from(code));
    if (matches && (previous === null || counter > BigInt(previous))) accepted = counter;
  }
  return accepted;
}
