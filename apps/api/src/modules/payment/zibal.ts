import { createHash } from 'node:crypto';
import type {
  PaymentProvider,
  ProviderStartRequest,
  ProviderStartResult,
  VerifiedProviderEvent,
} from './providers.js';

type Fetcher = typeof fetch;
export interface ZibalConfig {
  merchant: string;
  gatewayOrigin?: string;
  timeoutMs?: number;
}
export class ZibalProviderError extends Error {
  constructor(readonly code: string) {
    super('Zibal provider error: ' + code);
    this.name = 'ZibalProviderError';
  }
}
export function assertZibalTrackId(value: unknown): string {
  const id = String(value ?? '');
  if (!/^[1-9]\d{0,17}$/.test(id) || BigInt(id) > BigInt(Number.MAX_SAFE_INTEGER))
    throw new ZibalProviderError('invalid_track_id');
  return id;
}
export function assertZibalIrrAmount(value: string): number {
  if (!/^[1-9]\d*$/.test(value)) throw new ZibalProviderError('invalid_amount');
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new ZibalProviderError('amount_exceeds_safe_integer');
  return n;
}
function parseResponse(text: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ZibalProviderError('invalid_response_json');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ZibalProviderError('invalid_response');
  return value as Record<string, unknown>;
}
export class ZibalPaymentProvider implements PaymentProvider {
  readonly code = 'zibal';
  readonly #merchant: string;
  readonly #origin: string;
  readonly #timeoutMs: number;
  readonly #fetch: Fetcher;
  constructor(config: ZibalConfig, transport: Fetcher = fetch) {
    if (!/^[A-Za-z0-9_-]{3,128}$/.test(config.merchant))
      throw new ZibalProviderError('merchant_not_configured');
    this.#merchant = config.merchant;
    const origin = config.gatewayOrigin ?? 'https://gateway.zibal.ir';
    const url = new URL(origin);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      url.origin !== origin
    )
      throw new ZibalProviderError('invalid_gateway_origin');
    this.#origin = url.origin;
    this.#timeoutMs = config.timeoutMs ?? 5000;
    if (!Number.isSafeInteger(this.#timeoutMs) || this.#timeoutMs < 500 || this.#timeoutMs > 15000)
      throw new ZibalProviderError('invalid_timeout');
    this.#fetch = transport;
  }
  async #post(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.#fetch(this.#origin + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
    } catch {
      throw new ZibalProviderError('gateway_unavailable');
    }
    if (!response.ok) throw new ZibalProviderError('gateway_http_error');
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new ZibalProviderError('gateway_body_unavailable');
    }
    if (text.length > 12000) throw new ZibalProviderError('oversized_gateway_response');
    return parseResponse(text);
  }
  async start(request: ProviderStartRequest): Promise<ProviderStartResult> {
    const amount = assertZibalIrrAmount(request.amountIrr);
    const callback = new URL(request.callbackUrl);
    if (
      callback.protocol !== 'https:' ||
      callback.username ||
      callback.password ||
      callback.hash ||
      !callback.hostname ||
      callback.searchParams.has('trackId')
    )
      throw new ZibalProviderError('invalid_callback_url');
    const r = await this.#post('/v1/request', {
      merchant: this.#merchant,
      amount,
      callbackUrl: callback.toString(),
      description: 'Daromarket order ' + request.orderId,
    });
    if (r.result !== 100) throw new ZibalProviderError('request_rejected');
    const trackId = assertZibalTrackId(r.trackId);
    return { providerReference: trackId, redirectUrl: this.#origin + '/start/' + trackId };
  }
  async verifyPayment(input: {
    trackId: string;
    expectedAmountIrr: string;
  }): Promise<VerifiedProviderEvent> {
    const trackId = assertZibalTrackId(input.trackId);
    const expected = assertZibalIrrAmount(input.expectedAmountIrr);
    const r = await this.#post('/v1/verify', {
      merchant: this.#merchant,
      trackId: Number(trackId),
    });
    // Only authoritative, amount-matched server-to-server verification captures funds.
    // Some Zibal versions return status 1 with result=100; fail closed for all others.
    if (![100, 201].includes(Number(r.result)) || r.status !== 1)
      throw new ZibalProviderError('not_verified');
    if (typeof r.amount !== 'number' || !Number.isSafeInteger(r.amount) || r.amount !== expected)
      throw new ZibalProviderError('amount_mismatch');
    const receiptReference = r.refNumber;
    if (receiptReference != null && !/^[0-9]{1,32}$/.test(String(receiptReference)))
      throw new ZibalProviderError('invalid_receipt_reference');
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          trackId,
          result: r.result,
          status: r.status,
          amount: r.amount,
          refNumber: receiptReference ?? null,
        }),
      )
      .digest('hex');
    return {
      externalEventId: 'zibal:verified:' + trackId,
      providerReference: trackId,
      outcome: 'captured',
      payloadHash,
    };
  }
  redirectUrl(trackId: string): string {
    return this.#origin + '/start/' + assertZibalTrackId(trackId);
  }
  async refund(): Promise<never> {
    throw new ZibalProviderError('refund_not_supported_by_verified_api');
  }
  async verifyRefundCallback(): Promise<never> {
    throw new ZibalProviderError('refund_not_supported_by_verified_api');
  }
  async verifyCallback(
    _headers: Record<string, string>,
    _body: Uint8Array,
  ): Promise<VerifiedProviderEvent> {
    // Callback parameters are user-controllable and cannot establish captured payment.
    throw new ZibalProviderError('server_side_reconciliation_required');
  }
}
