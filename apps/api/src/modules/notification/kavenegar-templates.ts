import type { BackendConfig } from '../../config/environment.js';
import { DomainError } from '../../foundation/domain-error.js';

type Sms = BackendConfig['sms'];
export type ProviderTemplate = {
  name: string;
  smsMessage: string;
  approvalStatus: 'Approved' | 'Rejected' | 'PendingReview';
};
function configured(sms: Sms): Extract<Sms, { provider: 'kavenegar' }> {
  if (sms.provider !== 'kavenegar') throw new DomainError('ServiceUnavailable');
  return sms;
}
async function request(
  sms: Extract<Sms, { provider: 'kavenegar' }>,
  method: 'templatelist' | 'addtemplate',
  body: Record<string, string>,
  transport: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const url =
    'https://api.kavenegar.com/v1/' +
    encodeURIComponent(sms.apiKey) +
    '/verify/' +
    method +
    '.json';
  let response: Response;
  try {
    response = await transport(url, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
      redirect: 'error',
      signal: AbortSignal.timeout(sms.timeoutMs),
    });
  } catch {
    throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
  }
  if (!data || typeof data !== 'object') throw new DomainError('ServiceUnavailable');
  const record = data as Record<string, unknown>;
  const info = record['return'];
  const status =
    info && typeof info === 'object' ? (info as Record<string, unknown>)['status'] : undefined;
  if (!response.ok || status !== 200)
    throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
  return record;
}
function parseTemplate(x: unknown): ProviderTemplate | null {
  if (!x || typeof x !== 'object') return null;
  const t = x as Record<string, unknown>;
  const name = t['name'];
  const message = t['smsMessage'] ?? t['smsmessage'];
  const status = t['approvalStatus'] ?? t['approvalstatus'];
  if (
    typeof name !== 'string' ||
    typeof message !== 'string' ||
    (status !== 'Approved' && status !== 'Rejected' && status !== 'PendingReview')
  )
    return null;
  return { name, smsMessage: message, approvalStatus: status };
}
export async function listProviderTemplates(
  sms: Sms,
  transport: typeof fetch = fetch,
): Promise<{ items: ProviderTemplate[] }> {
  const c = configured(sms);
  const all: ProviderTemplate[] = [];
  for (let page = 1; page <= 5; page++) {
    const result = await request(c, 'templatelist', { page: String(page) }, transport);
    if (!Array.isArray(result['entries']))
      throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
    const parsed = (result['entries'] as unknown[]).map(parseTemplate);
    if (parsed.some((x) => x === null))
      throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
    all.push(...(parsed as ProviderTemplate[]));
    const meta = result['metadata'];
    const count =
      meta && typeof meta === 'object'
        ? (meta as Record<string, unknown>)['TotalPages']
        : undefined;
    if (
      (count !== undefined && Number(page) >= Number(count)) ||
      (result['entries'] as unknown[]).length < 200
    )
      break;
  }
  return { items: all };
}
export async function submitProviderOtpTemplate(
  sms: Sms,
  name: string,
  body: string,
  transport: typeof fetch = fetch,
): Promise<void> {
  const c = configured(sms);
  if (!/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(name) || !body.includes('{otp}'))
    throw new DomainError('ValidationError');
  const response = await request(
    c,
    'addtemplate',
    {
      name,
      sourceType: '0',
      sendMethod: '1',
      fallBackMethod: '3',
      textMessage: body.replaceAll('{otp}', '%token'),
    },
    transport,
  );
  if (
    !response['entries'] ||
    typeof response['entries'] !== 'object' ||
    (response['entries'] as Record<string, unknown>)['name'] !== name
  )
    throw new DomainError('ServiceUnavailable', { dependency: 'sms-provider' });
}
export function approvedMatches(rows: ProviderTemplate[], name: string, body: string): boolean {
  return rows.some(
    (row) =>
      row.name === name &&
      row.approvalStatus === 'Approved' &&
      row.smsMessage.trim() === body.replaceAll('{otp}', '%token').trim(),
  );
}
