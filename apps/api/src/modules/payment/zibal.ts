import { createHash } from 'node:crypto';

const API = 'https://gateway.zibal.ir/v1/';
const START = 'https://gateway.zibal.ir/start/';
const MAX_IRR = 9_000_000_000_000;
const TRACK = /^[1-9][0-9]{0,17}$/;

export type ZibalConfig = {
  merchant: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};
export type ZibalVerifiedPayment = {
  providerReference: string;
  providerEventId: string;
  amountIrr: string;
  outcome: 'captured';
  payloadHash: string;
};
export class ZibalPaymentError extends Error {
  constructor(readonly reason: string) {
    super('Zibal payment could not be confirmed: ' + reason);
    this.name = 'ZibalPaymentError';
  }
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ZibalPaymentError('InvalidProviderResponse');
  return value as Record<string, unknown>;
}
function amountIrr(input: string): number {
  if (!/^[1-9][0-9]*$/.test(input)) throw new ZibalPaymentError('InvalidAmount');
  const value = Number(input);
  if (!Number.isSafeInteger(value) || value > MAX_IRR) throw new ZibalPaymentError('InvalidAmount');
  return value;
}
function trackId(input: unknown): string {
  const id = typeof input === 'number' && Number.isSafeInteger(input) ? String(input) : input;
  if (typeof id !== 'string' || !TRACK.test(id) || !Number.isSafeInteger(Number(id)))
    throw new ZibalPaymentError('InvalidTrackId');
  return id;
}
function callbackUrl(input: string): string {
  const url = new URL(input);
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.hash)
    throw new ZibalPaymentError('InvalidCallbackUrl');
  return url.toString();
}

/**
 * Server-side transport only. No merchant credentials or callback result are trusted from the browser.
 * A redirect/callback does not prove capture; verify() independently calls Zibal.
 */
export class ZibalGateway {
  private readonly merchant: string;
  private readonly timeoutMs: number;
  private readonly transport: typeof fetch;
  constructor(config: ZibalConfig) {
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(config.merchant))
      throw new ZibalPaymentError('InvalidMerchant');
    this.merchant = config.merchant;
    this.timeoutMs = config.timeoutMs ?? 5000;
    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 500 || this.timeoutMs > 15000)
      throw new ZibalPaymentError('InvalidTimeout');
    this.transport = config.fetchImpl ?? fetch;
  }
  private async post(endpoint: 'request' | 'verify', input: Record<string, unknown>) {
    let response: Response;
    try {
      response = await this.transport(API + endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ merchant: this.merchant, ...input }),
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'error',
      });
      if (!response.ok) throw new ZibalPaymentError('ProviderHttpError');
      const type = response.headers.get('content-type') ?? '';
      if (!type.toLowerCase().includes('application/json'))
        throw new ZibalPaymentError('ProviderContentType');
      const content = await response.text();
      if (content.length > 16_384) throw new ZibalPaymentError('ProviderResponseTooLarge');
      return object(JSON.parse(content));
    } catch (error) {
      if (error instanceof ZibalPaymentError) throw error;
      throw new ZibalPaymentError('ProviderUnavailable');
    }
  }
  async request(input: { amountIrr: string; callbackUrl: string; orderId: string }) {
    const amount = amountIrr(input.amountIrr);
    const callback = callbackUrl(input.callbackUrl);
    if (!/^[0-9a-f-]{36}$/i.test(input.orderId)) throw new ZibalPaymentError('InvalidOrderId');
    const data = await this.post('request', {
      amount,
      callbackUrl: callback,
      orderId: input.orderId,
    });
    if (data.result !== 100) throw new ZibalPaymentError('ProviderRequestRejected');
    const reference = trackId(data.trackId);
    return { providerReference: reference, redirectUrl: START + reference };
  }
  async verify(input: {
    providerReference: string;
    expectedAmountIrr: string;
  }): Promise<ZibalVerifiedPayment> {
    const expected = amountIrr(input.expectedAmountIrr);
    const reference = trackId(input.providerReference);
    const data = await this.post('verify', { trackId: Number(reference) });
    // 201 means already verified at PSP; still require paid status AND exact amount.
    if (data.result !== 100 && data.result !== 201)
      throw new ZibalPaymentError('PaymentNotVerified');
    // Strict checks: HTTP 200 / callback success never prove paid; amount must match order.
    if (data.status !== 1) throw new ZibalPaymentError('UnexpectedPaymentStatus');
    const paid =
      typeof data.amount === 'number' && Number.isSafeInteger(data.amount)
        ? data.amount
        : typeof data.amount === 'string' && /^[0-9]+$/.test(data.amount)
          ? Number(data.amount)
          : NaN;
    if (paid !== expected) throw new ZibalPaymentError('AmountMismatch');
    const eventId = 'zibal-verified:' + reference;
    return {
      providerReference: reference,
      providerEventId: eventId,
      amountIrr: String(paid),
      outcome: 'captured',
      payloadHash: createHash('sha256')
        .update(
          JSON.stringify({
            trackId: reference,
            amount: String(paid),
            status: data.status,
          }),
        )
        .digest('hex'),
    };
  }
}
