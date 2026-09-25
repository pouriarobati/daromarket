export type ProviderStartRequest = {
  attemptId: string;
  orderId: string;
  amountIrr: string;
  callbackUrl: string;
};

export type ProviderStartResult = {
  providerReference: string;
  redirectUrl: string;
};

export type ProviderRefundRequest = {
  refundId: string;
  paymentId: string;
  providerReference: string;
  amountIrr: string;
  callbackUrl: string;
};

export type ProviderRefundStartResult = {
  providerRefundReference: string;
};

export type VerifiedRefundEvent = {
  externalEventId: string;
  providerRefundReference: string;
  outcome: 'succeeded' | 'failed';
  payloadHash: string;
  failureCode?: string | null;
};

export type VerifiedProviderEvent = {
  externalEventId: string;
  providerReference: string;
  outcome: 'authorized' | 'captured' | 'failed';
  payloadHash: string;
  failureCode?: string | null;
};

export interface PaymentProvider {
  readonly code: string;
  start(request: ProviderStartRequest): Promise<ProviderStartResult>;
  verifyCallback(headers: Record<string, string>, body: Uint8Array): Promise<VerifiedProviderEvent>;
  refund(request: ProviderRefundRequest): Promise<ProviderRefundStartResult>;
  verifyRefundCallback(
    headers: Record<string, string>,
    body: Uint8Array,
  ): Promise<VerifiedRefundEvent>;
}

export class PaymentProviderRegistry {
  readonly #providers = new Map<string, PaymentProvider>();

  register(provider: PaymentProvider): void {
    if (this.#providers.has(provider.code)) throw new Error('Payment provider already registered');
    this.#providers.set(provider.code, provider);
  }

  get(code: string): PaymentProvider | null {
    return this.#providers.get(code) ?? null;
  }

  codes(): string[] {
    return [...this.#providers.keys()].sort();
  }
}
