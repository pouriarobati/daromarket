import { createHash } from 'node:crypto';
import type {
  PaymentProvider,
  ProviderStartRequest,
  ProviderStartResult,
  ProviderRefundRequest,
  ProviderRefundStartResult,
  VerifiedRefundEvent,
  VerifiedProviderEvent,
} from './providers.js';

const GATEWAY = 'https://gateway.zibal.ir';
const IRR = /^[1-9][0-9]{0,14}$/;
const TRACK = /^[1-9][0-9]{0,18}$/;
type Transport = typeof fetch;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('ZibalInvalidResponse');
  return value as Record<string, unknown>;
}

export function zibalTrackId(value: unknown): string {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value)))
    throw new Error('ZibalInvalidTrackId');
  const string = String(value);
  if (!TRACK.test(string) || !Number.isSafeInteger(Number(string)))
    throw new Error('ZibalInvalidTrackId');
  return string;
}

export function verifyZibalAmount(amount: unknown, expectedIrr: string): void {
  if (!IRR.test(expectedIrr) || !Number.isSafeInteger(Number(expectedIrr)))
    throw new Error('InvalidPaymentAmountIRR');
  if (
    (typeof amount !== 'number' || !Number.isSafeInteger(amount)) &&
    (typeof amount !== 'string' || !IRR.test(amount))
  )
    throw new Error('ZibalInvalidVerifiedAmount');
  if (String(amount) !== expectedIrr) throw new Error('ZibalPaymentAmountMismatch');
}

export function classifyZibalVerification(
  payload: unknown,
  expectedTrackId: string,
  expectedIrr: string,
): { outcome: 'captured' | 'pending'; eventId: string; payloadHash: string } {
  const value = record(payload);
  if (value['trackId'] !== undefined)
    if (zibalTrackId(value['trackId']) !== expectedTrackId)
      throw new Error('ZibalVerifiedTrackIdMismatch');
  const result = value['result'];
  if (result === 202 || result === 203)
    return { outcome: 'pending', eventId: 'zibal:pending:' + expectedTrackId, payloadHash: '' };
  if (result !== 100 && result !== 201) throw new Error('ZibalVerificationRejected');
  verifyZibalAmount(value['amount'], expectedIrr);
  if (value['status'] !== 1 && value['status'] !== 2)
    throw new Error('ZibalUnexpectedTransactionStatus');
  if (result === 201 && value['status'] !== 2)
    throw new Error('ZibalAlreadyVerifiedStatusConflict');
  return {
    outcome: 'captured',
    eventId: 'zibal:captured:' + expectedTrackId,
    payloadHash: createHash('sha256')
      .update(
        JSON.stringify({
          trackId: expectedTrackId,
          result,
          status: value['status'],
          amount: expectedIrr,
          refNumber:
            typeof value['refNumber'] === 'number' || typeof value['refNumber'] === 'string'
              ? String(value['refNumber'])
              : null,
        }),
      )
      .digest('hex'),
  };
}

export class ZibalPaymentProvider implements PaymentProvider {
  readonly code = 'zibal';
  constructor(
    private readonly merchant: string,
    private readonly transport: Transport = fetch,
    private readonly timeoutMs = 5000,
  ) {
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(merchant)) throw new Error('ZibalMerchantInvalid');
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 10000)
      throw new Error('ZibalTimeoutInvalid');
  }
  private async post(path: '/v1/request' | '/v1/verify', payload: Record<string, unknown>) {
    const response = await this.transport(GATEWAY + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error('ZibalServiceUnavailable');
    const length = response.headers.get('content-length');
    if (length !== null && Number(length) > 8192) throw new Error('ZibalResponseTooLarge');
    const text = await response.text();
    if (text.length > 8192) throw new Error('ZibalResponseTooLarge');
    try {
      return record(JSON.parse(text) as unknown);
    } catch {
      throw new Error('ZibalInvalidResponse');
    }
  }
  async start(request: ProviderStartRequest): Promise<ProviderStartResult> {
    if (!IRR.test(request.amountIrr) || !Number.isSafeInteger(Number(request.amountIrr)))
      throw new Error('InvalidPaymentAmountIRR');
    const callback = new URL(request.callbackUrl);
    if (
      callback.protocol !== 'https:' ||
      !callback.hostname ||
      callback.username ||
      callback.password ||
      callback.hash
    )
      throw new Error('ZibalCallbackUrlInvalid');
    const result = await this.post('/v1/request', {
      merchant: this.merchant,
      amount: Number(request.amountIrr),
      callbackUrl: request.callbackUrl,
      description: 'سفارش دارومارکت ' + request.orderId,
    });
    if (result['result'] !== 100) throw new Error('ZibalRequestRejected');
    const trackId = zibalTrackId(result['trackId']);
    return { providerReference: trackId, redirectUrl: GATEWAY + '/start/' + trackId };
  }
  async verifyTrackId(trackId: string, expectedAmountIrr: string) {
    zibalTrackId(trackId);
    const response = await this.post('/v1/verify', {
      merchant: this.merchant,
      trackId: Number(trackId),
    });
    return classifyZibalVerification(response, trackId, expectedAmountIrr);
  }
  verifyCallback(
    _headers: Record<string, string>,
    _body: Uint8Array,
  ): Promise<VerifiedProviderEvent> {
    return Promise.reject(new Error('ZibalCallbackRequiresStoredAttemptAndServerSideVerification'));
  }
  refund(_request: ProviderRefundRequest): Promise<ProviderRefundStartResult> {
    return Promise.reject(new Error('ZibalRefundContractNotApproved'));
  }
  verifyRefundCallback(
    _headers: Record<string, string>,
    _body: Uint8Array,
  ): Promise<VerifiedRefundEvent> {
    return Promise.reject(new Error('ZibalRefundContractNotApproved'));
  }
}
