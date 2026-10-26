import { createHash } from 'node:crypto';

export type DigipayEnvironment = 'uat' | 'live';
export type DigipayInstallmentType = 5 | 13;
export type DigipayConfig = {
  environment: DigipayEnvironment;
  username: string;
  password: string;
  clientId: string;
  clientSecret: string;
  timeoutMs: number;
  approvedLiveRedirectHost?: string;
  fetchImpl?: typeof fetch;
};
export type DigipayBasketItem = {
  sellerId: string;
  supplierId: string;
  productCode: string;
  brand: string;
  productType: 1 | 2 | 3 | 4;
  count: number;
  categoryId: string;
};
const HOSTS = {
  uat: { api: 'https://uat.mydigipay.info/digipay/api/', web: 'uatweb.mydigipay.info' },
  live: { api: 'https://api.mydigipay.com/digipay/api/', web: 'www.mydigipay.com' },
} as const;
const ticketPattern = /^v[0-9]+:[a-zA-Z0-9_-]{12,160}$/;
const trackingPattern = /^[A-Za-z0-9_-]{6,100}$/;
const providerPattern = /^[a-f0-9-]{36}$/i;
export class DigipayGatewayError extends Error {
  constructor(readonly code: string) {
    super('Digipay gateway could not confirm the operation: ' + code);
    this.name = 'DigipayGatewayError';
  }
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new DigipayGatewayError('InvalidResponse');
  return value as Record<string, unknown>;
}
function amount(value: string): number {
  if (!/^[1-9][0-9]{0,15}$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new DigipayGatewayError('InvalidAmount');
  return Number(value);
}
function exactAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string') return amount(value);
  throw new DigipayGatewayError('AmountMismatch');
}
function success(value: Record<string, unknown>): void {
  if (record(value.result).status !== 0) throw new DigipayGatewayError('Rejected');
}
export function validDigipayProviderId(value: unknown): value is string {
  return typeof value === 'string' && providerPattern.test(value);
}
export function validDigipayTrackingCode(value: unknown): value is string {
  return typeof value === 'string' && trackingPattern.test(value);
}

// Repeat this validation when resuming a stored link; never trust a database URL
// or rebuild a payment destination from a Digipay ticket.
export function isApprovedDigipayRedirectUrl(
  value: unknown,
  expectedHost: string,
): value is string {
  if (typeof value !== 'string' || value.length > 2048 || !expectedHost) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === expectedHost &&
      url.port === '' &&
      url.pathname.startsWith('/web-pay/') &&
      url.pathname.length > '/web-pay/'.length &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.toString() === value
    );
  } catch {
    return false;
  }
}
export class DigipayGateway {
  private cached: { token: string; expiry: number } | null = null;
  private readonly transport: typeof fetch;
  private readonly api: string;
  private readonly web: string;
  constructor(private readonly config: DigipayConfig) {
    for (const key of ['username', 'password', 'clientId', 'clientSecret'] as const)
      if (!config[key] || config[key].length > 512)
        throw new DigipayGatewayError('MissingCredentials');
    if (!Number.isInteger(config.timeoutMs) || config.timeoutMs < 500 || config.timeoutMs > 15000)
      throw new DigipayGatewayError('InvalidTimeout');
    const origin = HOSTS[config.environment];
    if (!origin) throw new DigipayGatewayError('InvalidEnvironment');
    this.api = origin.api;
    if (config.environment === 'live') {
      if (
        !config.approvedLiveRedirectHost ||
        !/^[a-z0-9.-]+\.mydigipay\.com$/.test(config.approvedLiveRedirectHost)
      )
        throw new DigipayGatewayError('MissingApprovedRedirectHost');
      this.web = config.approvedLiveRedirectHost;
    } else this.web = origin.web;
    this.transport = config.fetchImpl ?? fetch;
  }
  private async http(path: string, options: RequestInit): Promise<Record<string, unknown>> {
    try {
      const response = await this.transport(this.api + path, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      if (!response.ok) throw new DigipayGatewayError('HttpError');
      if (!(response.headers.get('content-type') ?? '').toLowerCase().includes('application/json'))
        throw new DigipayGatewayError('InvalidContentType');
      const body = await response.text();
      if (body.length > 16384) throw new DigipayGatewayError('ResponseTooLarge');
      return record(JSON.parse(body));
    } catch (error) {
      if (error instanceof DigipayGatewayError) throw error;
      throw new DigipayGatewayError('ProviderUnavailable');
    }
  }
  private async token(): Promise<string> {
    if (this.cached && this.cached.expiry > Date.now() + 60000) return this.cached.token;
    const form = new FormData();
    form.set('username', this.config.username);
    form.set('password', this.config.password);
    form.set('grant_type', 'password');
    const data = await this.http('oauth/token', {
      method: 'POST',
      headers: {
        authorization:
          'Basic ' +
          Buffer.from(this.config.clientId + ':' + this.config.clientSecret).toString('base64'),
      },
      body: form,
    });
    if (
      typeof data.access_token !== 'string' ||
      !data.access_token ||
      typeof data.expires_in !== 'number' ||
      data.expires_in < 60
    )
      throw new DigipayGatewayError('InvalidToken');
    this.cached = { token: data.access_token, expiry: Date.now() + data.expires_in * 1000 };
    return data.access_token;
  }
  private async apiPost(path: string, payload: Record<string, unknown>, ticket = false) {
    const token = await this.token();
    return this.http(path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': 'application/json; charset=UTF-8',
        ...(ticket ? { agent: 'WEB', 'digipay-version': '2022-02-02' } : {}),
      },
      body: JSON.stringify(payload),
    });
  }
  async request(input: {
    providerId: string;
    amountIrr: string;
    cellNumber: string;
    callbackUrl: string;
    basketId: string;
    items: DigipayBasketItem[];
  }) {
    if (!validDigipayProviderId(input.providerId))
      throw new DigipayGatewayError('InvalidProviderId');
    const price = amount(input.amountIrr);
    if (!/^09[0-9]{9}$/.test(input.cellNumber)) throw new DigipayGatewayError('InvalidCellNumber');
    const callback = new URL(input.callbackUrl);
    if (
      callback.protocol !== 'https:' ||
      callback.username ||
      callback.password ||
      callback.hash ||
      callback.search
    )
      throw new DigipayGatewayError('InvalidCallback');
    if (!input.basketId || !input.items.length || input.items.length > 100)
      throw new DigipayGatewayError('InvalidBasket');
    for (const item of input.items)
      if (
        !item.sellerId ||
        !item.supplierId ||
        !item.productCode ||
        !item.brand ||
        !item.categoryId ||
        ![1, 2, 3, 4].includes(item.productType) ||
        !Number.isInteger(item.count) ||
        item.count < 1
      )
        throw new DigipayGatewayError('IncompleteInstallmentBasket');
    const value = await this.apiPost(
      'tickets/business?type=11',
      {
        amount: price,
        cellNumber: input.cellNumber,
        providerId: input.providerId,
        callbackUrl: callback.toString(),
        basketDetailsDto: { basketId: input.basketId, items: input.items },
      },
      true,
    );
    success(value);
    if (
      typeof value.ticket !== 'string' ||
      !ticketPattern.test(value.ticket) ||
      typeof value.redirectUrl !== 'string'
    )
      throw new DigipayGatewayError('InvalidTicket');
    if (!isApprovedDigipayRedirectUrl(value.redirectUrl, this.web))
      throw new DigipayGatewayError('InvalidRedirect');
    return { ticket: value.ticket, redirectUrl: value.redirectUrl };
  }
  /**
   * Confirms physical delivery for a *previously verified* credit purchase.
   * Caller must persist an exclusive delivery claim before this network call.
   */
  async deliver(input: {
    trackingCode: string;
    type: DigipayInstallmentType;
    deliveryDate: number;
    invoiceNumber: string;
    products: string[];
  }): Promise<void> {
    if (
      !validDigipayTrackingCode(input.trackingCode) ||
      ![5, 13].includes(input.type) ||
      !Number.isSafeInteger(input.deliveryDate) ||
      input.deliveryDate <= 0 ||
      input.deliveryDate > Date.now() ||
      !/^[A-Za-z0-9-]{6,40}$/.test(input.invoiceNumber) ||
      !Array.isArray(input.products) ||
      !input.products.length ||
      input.products.length > 100 ||
      input.products.some((code) => typeof code !== 'string' || !code.trim() || code.length > 200)
    )
      throw new DigipayGatewayError('InvalidDelivery');
    const response = await this.apiPost('purchases/deliver?type=' + input.type, {
      deliveryDate: input.deliveryDate,
      invoiceNumber: input.invoiceNumber,
      trackingCode: input.trackingCode,
      products: input.products,
    });
    success(response);
  }

  async verify(input: {
    providerId: string;
    trackingCode: string;
    type: DigipayInstallmentType;
    expectedAmountIrr: string;
  }) {
    if (
      !validDigipayProviderId(input.providerId) ||
      !validDigipayTrackingCode(input.trackingCode) ||
      ![5, 13].includes(input.type)
    )
      throw new DigipayGatewayError('InvalidVerification');
    const expected = amount(input.expectedAmountIrr);
    const data = await this.apiPost('purchases/verify?type=' + input.type, {
      trackingCode: input.trackingCode,
      providerId: input.providerId,
    });
    success(data);
    if (
      data.providerId !== input.providerId ||
      data.trackingCode !== input.trackingCode ||
      exactAmount(data.amount) !== expected ||
      data.paymentGateway !== 4
    )
      throw new DigipayGatewayError('ProviderVerificationMismatch');
    return {
      providerEventId: 'digipay-verified:' + input.trackingCode,
      providerReference: input.providerId,
      outcome: 'captured' as const,
      payloadHash: createHash('sha256')
        .update(
          JSON.stringify({
            providerId: input.providerId,
            trackingCode: input.trackingCode,
            amount: expected,
            gateway: 4,
          }),
        )
        .digest('hex'),
    };
  }
}
