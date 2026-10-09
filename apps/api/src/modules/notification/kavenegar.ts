import type { BackendConfig } from '../../config/environment.js';
import { normalizeIranMobile } from '../../foundation/locale-input.js';

/**
 * Kavenegar REST adapter. All provider secrets and message contents stay out of
 * exceptions, telemetry and logs. No automatic retry: a timeout may mean the
 * provider accepted the message even if its response was lost.
 */
type Settings = BackendConfig['sms'];
type Fields = Record<string, string>;

export class SmsDeliveryError extends Error {
  constructor(
    readonly reason: 'NotConfigured' | 'InvalidInput' | 'Rejected' | 'Unavailable',
    readonly providerStatus?: number,
  ) {
    super('SMS provider ' + reason);
    this.name = 'SmsDeliveryError';
  }
}

function configured(settings: Settings): Extract<Settings, { provider: 'kavenegar' }> {
  if (settings.provider !== 'kavenegar') throw new SmsDeliveryError('NotConfigured');
  return settings;
}

function entryId(entries: unknown): string {
  const first: unknown = Array.isArray(entries) ? (entries as unknown[])[0] : entries;
  if (!first || typeof first !== 'object') throw new SmsDeliveryError('Rejected');
  const deliveryState = (first as Record<string, unknown>)['status'];
  if (typeof deliveryState === 'number' && [6, 11, 13, 14, 100].includes(deliveryState))
    throw new SmsDeliveryError('Rejected', deliveryState);
  const value = (first as Record<string, unknown>)['messageid'];
  if (!(typeof value === 'string' || (typeof value === 'number' && Number.isSafeInteger(value))))
    throw new SmsDeliveryError('Rejected');
  return String(value);
}

async function submit(
  settings: Extract<Settings, { provider: 'kavenegar' }>,
  scope: 'verify/lookup' | 'sms/send',
  fields: Fields,
  transport: typeof fetch,
): Promise<string> {
  // The REST API requires the key as a URL segment. Never log request URLs.
  const url =
    'https://api.kavenegar.com/v1/' + encodeURIComponent(settings.apiKey) + '/' + scope + '.json';
  let response: Response;
  try {
    response = await transport(url, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields),
      redirect: 'error',
      signal: AbortSignal.timeout(settings.timeoutMs),
    });
  } catch {
    throw new SmsDeliveryError('Unavailable');
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new SmsDeliveryError('Rejected', response.status);
  }
  if (!data || typeof data !== 'object') throw new SmsDeliveryError('Rejected', response.status);
  const record = data as Record<string, unknown>;
  const result = record['return'];
  const status =
    result && typeof result === 'object'
      ? (result as Record<string, unknown>)['status']
      : undefined;
  if (!response.ok || status !== 200)
    throw new SmsDeliveryError('Rejected', typeof status === 'number' ? status : response.status);

  return entryId(record['entries']);
}

export async function sendKavenegarOtp(
  settings: Settings,
  mobile: string,
  code: string,
  transport: typeof fetch = fetch,
): Promise<string> {
  const config = configured(settings);
  if (!/^[0-9]{6}$/.test(code)) throw new SmsDeliveryError('InvalidInput');
  const receptor = normalizeIranMobile(mobile);
  return submit(
    config,
    'verify/lookup',
    { receptor, token: code, template: config.otpTemplate, type: 'sms' },
    transport,
  );
}

/** Building block for order/shipping/stock alerts via an eventual outbox worker. */
export async function sendTransactionalSms(
  settings: Settings,
  mobile: string,
  message: string,
  transport: typeof fetch = fetch,
): Promise<string> {
  const config = configured(settings);
  if (!config.sender) throw new SmsDeliveryError('NotConfigured');
  if (!message.trim() || message.length > 1800) throw new SmsDeliveryError('InvalidInput');
  const receptor = normalizeIranMobile(mobile);
  return submit(config, 'sms/send', { receptor, message, sender: config.sender }, transport);
}
