import { parcelWeightGrams, tapinPackageTareGrams } from './tapin-weight.js';

type TapinEnvelope<T> = {
  returns?: { status?: number; message?: string };
  entries?: T;
};

export type TapinClientConfig = {
  baseUrl: string;
  v4BaseUrl: string;
  publicBaseUrl: string;
  authorization: string;
  shopId: string;
  timeoutMs: number;
};

export type TapinProduct = {
  count: number;
  discountIrr: string;
  priceIrr: string;
  title: string;
  weightG: number;
};

export type TapinReceiver = {
  address: string;
  provinceName: string;
  cityName: string;
  postalCode: string;
  firstName: string;
  lastName: string;
  mobile: string;
  email: string | null;
};

export type TapinMethodConfig = {
  orderType: 0 | 1 | 3;
  boxId: number;
  packageWeightG: number;
  registerType: 0 | 1 | 2;
  contentType: 1 | 2 | 3 | 4;
  payType: 0 | 1 | 2 | 3;
  employeeCode: number;
  kioskId: number | null;
};

export type TapinPrice = {
  totalPriceIrr: string;
  totalSendPriceIrr: string;
  totalServicePriceIrr: string;
  totalWeightG: number;
};

export type TipaxMethodConfig = {
  productTypeId: 1 | 2 | 3 | 4;
  paymentType: 10 | 20;
  serviceType: 2 | 7;
  deliveryType: 10 | 20;
  pickupType: 10 | 20;
  registerType: 0 | 2;
  packageWeightG: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  enableLabelPrivacy: boolean;
};

export type TipaxPrice = {
  totalPriceIrr: string;
  totalSendPriceIrr: string;
  totalPanelPriceIrr: string;
  totalWeightG: number;
};

export type TipaxRegistration = {
  orderId: string;
  barcode: string;
  status: number;
};

export type TipaxStatus = {
  orderId: string;
  manualId: string;
  barcode: string;
  status: number;
};

export type TapinRegistration = {
  orderId: string;
  barcode: string;
  status: number;
};

export type TapinStatus = {
  orderId: string;
  barcode: string | null;
  status: number;
};

export type TapinBox = {
  id: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  title: string;
};

export class TapinError extends Error {
  constructor(
    readonly code: 'Unavailable' | 'Rejected' | 'InvalidResponse' | 'LocationNotFound',
    readonly providerStatus?: number,
    readonly providerIssue?: 'MinimumProductValue',
  ) {
    super('Tapin ' + code);
    this.name = 'TapinError';
  }
}

type LocationTree = Array<{
  code: number;
  title: string;
  cities: Array<{ code: number; title: string }>;
}>;

function normalizedFa(value: string): string {
  return value
    .normalize('NFKC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[\u200c\u200f\u202a-\u202e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeInteger(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(number)) throw new TapinError('InvalidResponse');
  return number;
}

function money(value: unknown): string {
  if (typeof value !== 'number' && typeof value !== 'string')
    throw new TapinError('InvalidResponse');
  const text = String(value);
  if (!/^[0-9]+(?:\.0+)?$/.test(text)) throw new TapinError('InvalidResponse');
  const integer = text.split('.')[0]!;
  if (!/^[0-9]{1,38}$/.test(integer)) throw new TapinError('InvalidResponse');
  return integer;
}

function jsonInteger(value: string, field: string): number {
  if (!/^[0-9]{1,15}$/.test(value))
    throw new Error('Tapin ' + field + ' is outside JSON integer range');
  const number = Number(value);
  if (!Number.isSafeInteger(number))
    throw new Error('Tapin ' + field + ' is outside JSON integer range');
  return number;
}

function tipaxDimensions(method: TipaxMethodConfig): {
  length: number;
  width: number;
  height: number;
} {
  if (
    ![method.lengthCm, method.widthCm, method.heightCm].every(
      (dimension) => Number.isSafeInteger(dimension) && dimension >= 5 && dimension <= 200,
    )
  )
    throw new TapinError('Rejected');
  return { length: method.lengthCm, width: method.widthCm, height: method.heightCm };
}

function tipaxWeight(products: TapinProduct[], packageWeightG: number): number {
  const total = parcelWeightGrams(products, packageWeightG);
  if (total > 6000) throw new TapinError('Rejected');
  return Math.max(1000, total);
}

function tipaxProducts(
  products: TapinProduct[],
  includeTitle: boolean,
): Array<Record<string, unknown>> {
  return products.map((product) => ({
    discount_per_count: jsonInteger(product.discountIrr, 'discount'),
    amount_per_count: jsonInteger(product.priceIrr, 'price'),
    weight_per_count: product.weightG,
    count: product.count,
    ...(includeTitle ? { title: product.title } : {}),
  }));
}

function recipientParts(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) throw new Error('Tapin recipient name is required');
  if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
}

export function tapinReceiver(input: {
  name: string;
  mobile: string;
  email: string | null;
  province: string;
  city: string;
  addressLine1: string;
  addressLine2: string | null;
  postalCode: string | null;
}): TapinReceiver {
  const postalCode = input.postalCode?.replace(/\D/g, '') ?? '';
  if (!/^\d{10}$/.test(postalCode)) throw new Error('Tapin requires a 10-digit postal code');
  const names = recipientParts(input.name);
  return {
    address: [input.addressLine1.trim(), input.addressLine2?.trim()].filter(Boolean).join('، '),
    provinceName: input.province,
    cityName: input.city,
    postalCode,
    firstName: names.firstName,
    lastName: names.lastName,
    mobile: input.mobile,
    email: input.email,
  };
}

export class TapinClient {
  private treeCache: { expiresAt: number; value: LocationTree } | null = null;

  constructor(private readonly config: TapinClientConfig) {}

  private async request<T>(
    baseUrl: string,
    path: string,
    init: RequestInit,
    authenticated: boolean,
    successStatuses: readonly number[] = [200],
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('accept', 'application/json');
    if (init.body !== undefined) headers.set('content-type', 'application/json');
    if (authenticated) headers.set('authorization', this.config.authorization);
    let response: Response;
    try {
      response = await fetch(new URL(path, baseUrl), {
        ...init,
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      throw new TapinError('Unavailable');
    }
    if (!response.ok) throw new TapinError('Unavailable', response.status);
    let payload: TapinEnvelope<T>;
    try {
      payload = (await response.json()) as TapinEnvelope<T>;
    } catch {
      throw new TapinError('InvalidResponse');
    }
    const providerStatus = payload.returns?.status;
    if (providerStatus === undefined || !successStatuses.includes(providerStatus)) {
      const entries: unknown = payload.entries;
      const messages =
        entries && typeof entries === 'object' && !Array.isArray(entries)
          ? (entries as Record<string, unknown>)['non_field_errors']
          : null;
      const minimumProductValue =
        successStatuses.includes(20) &&
        Number(providerStatus) === 10405 &&
        Array.isArray(messages) &&
        messages.some(
          (message: unknown) => typeof message === 'string' && message.includes('حداقل مبلغ محصول'),
        );
      throw new TapinError(
        'Rejected',
        Number.isFinite(Number(providerStatus)) ? Number(providerStatus) : undefined,
        minimumProductValue ? 'MinimumProductValue' : undefined,
      );
    }
    if (payload.entries === undefined) throw new TapinError('InvalidResponse');
    return payload.entries;
  }

  private post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    return this.request<T>(
      this.config.baseUrl,
      path,
      { method: 'POST', body: JSON.stringify(body) },
      true,
    );
  }

  private postV4<T>(path: string, body: Record<string, unknown>): Promise<T> {
    return this.request<T>(
      this.config.v4BaseUrl,
      path,
      { method: 'POST', body: JSON.stringify(body) },
      true,
      [20, 21],
    );
  }

  private async locationTree(): Promise<LocationTree> {
    if (this.treeCache && this.treeCache.expiresAt > Date.now()) return this.treeCache.value;
    const entries = await this.post<unknown>('state/tree/', {});
    if (!Array.isArray(entries)) throw new TapinError('InvalidResponse');
    const tree: LocationTree = entries.map((province) => {
      if (!province || typeof province !== 'object') throw new TapinError('InvalidResponse');
      const record = province as Record<string, unknown>;
      if (!Array.isArray(record['cities']) || typeof record['title'] !== 'string')
        throw new TapinError('InvalidResponse');
      return {
        code: safeInteger(record['code']),
        title: record['title'],
        cities: record['cities'].map((city) => {
          if (!city || typeof city !== 'object') throw new TapinError('InvalidResponse');
          const cityRecord = city as Record<string, unknown>;
          if (typeof cityRecord['title'] !== 'string') throw new TapinError('InvalidResponse');
          return { code: safeInteger(cityRecord['code']), title: cityRecord['title'] };
        }),
      };
    });
    this.treeCache = { expiresAt: Date.now() + 24 * 60 * 60 * 1000, value: tree };
    return tree;
  }

  async getLocationTree(): Promise<Readonly<LocationTree>> {
    return this.locationTree();
  }

  /** Tipax V4 city PKs are NOT interchangeable with postal V2 city codes. */
  async getTipaxCities(): Promise<
    ReadonlyArray<{
      pk: number;
      provincePk: number;
      title: string;
      provinceTitle: string;
      available: boolean;
    }>
  > {
    const entries = await this.postV4<unknown>('location/public/all/city/filter/', {
      shop_id: this.config.shopId,
    });
    if (
      !entries ||
      typeof entries !== 'object' ||
      !Array.isArray((entries as Record<string, unknown>)['cities'])
    )
      throw new TapinError('InvalidResponse');
    return ((entries as Record<string, unknown>)['cities'] as unknown[]).map((item) => {
      if (!item || typeof item !== 'object') throw new TapinError('InvalidResponse');
      const row = item as Record<string, unknown>;
      const pk = safeInteger(row['pk']);
      const provincePk = safeInteger(row['province_pk']);
      if (
        pk <= 0 ||
        provincePk <= 0 ||
        typeof row['title'] !== 'string' ||
        typeof row['province_title'] !== 'string'
      )
        throw new TapinError('InvalidResponse');
      const service = row['tipax'];
      return {
        pk,
        provincePk,
        title: row['title'],
        provinceTitle: row['province_title'],
        available: !!(
          service &&
          typeof service === 'object' &&
          (service as Record<string, unknown>)['is_available'] === true
        ),
      };
    });
  }

  async resolveLocation(
    provinceName: string,
    cityName: string,
  ): Promise<{ provinceCode: number; cityCode: number }> {
    const tree = await this.locationTree();
    const province = tree.find((item) => normalizedFa(item.title) === normalizedFa(provinceName));
    if (!province) throw new TapinError('LocationNotFound');
    const city = province.cities.find(
      (item) => normalizedFa(item.title) === normalizedFa(cityName),
    );
    if (!city) throw new TapinError('LocationNotFound');
    return { provinceCode: province.code, cityCode: city.code };
  }

  async checkPrice(input: {
    receiver: TapinReceiver;
    method: TapinMethodConfig;
    products: TapinProduct[];
    provinceCode?: number;
    cityCode?: number;
  }): Promise<TapinPrice & { provinceCode: number; cityCode: number }> {
    const location =
      input.provinceCode !== undefined && input.cityCode !== undefined
        ? { provinceCode: input.provinceCode, cityCode: input.cityCode }
        : await this.resolveLocation(input.receiver.provinceName, input.receiver.cityName);
    const entries = await this.post<Record<string, unknown>>('order/post/check-price/', {
      shop_id: this.config.shopId,
      address: input.receiver.address,
      city_code: location.cityCode,
      province_code: location.provinceCode,
      description: null,
      email: input.receiver.email,
      employee_code: input.method.employeeCode,
      first_name: input.receiver.firstName,
      last_name: input.receiver.lastName,
      mobile: input.receiver.mobile,
      phone: null,
      postal_code: input.receiver.postalCode,
      pay_type: input.method.payType,
      order_type: input.method.orderType,
      package_weight: tapinPackageTareGrams(input.products, input.method.packageWeightG),
      box_id: input.method.boxId,
      kiosk_id: input.method.kioskId,
      products: input.products.map((product) => ({
        count: product.count,
        discount: jsonInteger(product.discountIrr, 'discount'),
        price: jsonInteger(product.priceIrr, 'price'),
        title: product.title,
        weight: product.weightG,
        product_id: null,
      })),
    });
    return {
      provinceCode: location.provinceCode,
      cityCode: location.cityCode,
      totalPriceIrr: money(entries['total_price']),
      totalSendPriceIrr: money(entries['total_send_price']),
      totalServicePriceIrr: money(entries['total_service_price']),
      totalWeightG: safeInteger(entries['total_weight']),
    };
  }

  async checkTipaxPrice(input: {
    method: TipaxMethodConfig;
    products: TapinProduct[];
    provinceCode: number;
    cityCode: number;
  }): Promise<TipaxPrice> {
    const totalWeightG = tipaxWeight(input.products, input.method.packageWeightG);
    const dimensions = tipaxDimensions(input.method);
    const entries = await this.postV4<Record<string, unknown>>(
      'tipax/public/user/order/check-price/',
      {
        shop_id: this.config.shopId,
        receiver_province_id: input.provinceCode,
        receiver_city_id: input.cityCode,
        product_type_id: input.method.productTypeId,
        packing_type_id: 2,
        payment_type: input.method.paymentType,
        service_type: input.method.serviceType,
        delivery_type: input.method.deliveryType,
        pickup_type: input.method.pickupType,
        products: tipaxProducts(input.products, false),
        ...dimensions,
        package_weight: input.method.packageWeightG,
      },
    );
    return {
      totalPriceIrr: money(entries['total_receive_price']),
      totalSendPriceIrr: money(entries['total_send_price']),
      totalPanelPriceIrr: money(entries['total_panel_price']),
      totalWeightG: safeInteger(entries['total_weight'] ?? totalWeightG),
    };
  }

  async registerTipaxOrder(input: {
    manualId: string;
    receiver: TapinReceiver;
    latitude: number;
    longitude: number;
    method: TipaxMethodConfig;
    products: TapinProduct[];
    provinceCode: number;
    cityCode: number;
  }): Promise<TipaxRegistration> {
    tipaxWeight(input.products, input.method.packageWeightG);
    const dimensions = tipaxDimensions(input.method);
    const entries = await this.postV4<Record<string, unknown>>(
      'tipax/public/user/order/register/',
      {
        shop_id: this.config.shopId,
        receiver_province_id: input.provinceCode,
        receiver_city_id: input.cityCode,
        receiver_first_name: input.receiver.firstName,
        receiver_last_name: input.receiver.lastName,
        receiver_mobile: input.receiver.mobile,
        receiver_address: input.receiver.address,
        receiver_plaque: '-',
        receiver_unit: '-',
        receiver_floor: '-',
        receiver_postal_code: input.receiver.postalCode,
        receiver_lat: input.latitude,
        receiver_long: input.longitude,
        product_type_id: input.method.productTypeId,
        packing_type_id: 2,
        payment_type: input.method.paymentType,
        service_type: input.method.serviceType,
        delivery_type: input.method.deliveryType,
        pickup_type: input.method.pickupType,
        enable_label_privacy: input.method.enableLabelPrivacy,
        products: tipaxProducts(input.products, true),
        register_type: input.method.registerType,
        manual_id: input.manualId,
        package_weight: input.method.packageWeightG,
        ...dimensions,
      },
    );
    const orderId = entries['uuid'];
    const barcode = entries['contract_code'];
    if (typeof orderId !== 'string' || typeof barcode !== 'string')
      throw new TapinError('InvalidResponse');
    return { orderId, barcode, status: safeInteger(entries['status']) };
  }

  async bulkTipaxStatus(
    items: Array<{ manualId: string; barcode: string | null }>,
  ): Promise<TipaxStatus[]> {
    if (!items.length) return [];
    const entries = await this.postV4<Record<string, unknown>>(
      'tipax/public/user/order/get-status/bulk/',
      {
        shop_id: this.config.shopId,
        manual_ids: items.map((item) => item.manualId),
        barcodes: items.flatMap((item) => (item.barcode ? [item.barcode] : [])),
      },
    );
    const list = entries['list'];
    if (!Array.isArray(list)) throw new TapinError('InvalidResponse');
    return list.map((item) => {
      if (!item || typeof item !== 'object') throw new TapinError('InvalidResponse');
      const row = item as Record<string, unknown>;
      const orderId = row['uuid'];
      const manualId = row['manual_id'];
      const barcode = row['contract_code'];
      if (
        typeof orderId !== 'string' ||
        typeof manualId !== 'string' ||
        typeof barcode !== 'string'
      )
        throw new TapinError('InvalidResponse');
      return { orderId, manualId, barcode, status: safeInteger(row['status']) };
    });
  }

  async registerOrder(input: {
    manualId: string;
    receiver: TapinReceiver;
    method: TapinMethodConfig;
    products: TapinProduct[];
    provinceCode?: number;
    cityCode?: number;
  }): Promise<TapinRegistration> {
    const location =
      input.provinceCode !== undefined && input.cityCode !== undefined
        ? { provinceCode: input.provinceCode, cityCode: input.cityCode }
        : await this.resolveLocation(input.receiver.provinceName, input.receiver.cityName);
    const entries = await this.post<Record<string, unknown>>('order/post/register/', {
      register_type: input.method.registerType,
      shop_id: this.config.shopId,
      address: input.receiver.address,
      city_code: location.cityCode,
      province_code: location.provinceCode,
      description: null,
      email: input.receiver.email,
      employee_code: input.method.employeeCode,
      first_name: input.receiver.firstName,
      last_name: input.receiver.lastName,
      mobile: input.receiver.mobile,
      phone: null,
      postal_code: input.receiver.postalCode,
      pay_type: input.method.payType,
      order_type: input.method.orderType,
      box_id: input.method.boxId,
      kiosk_id: input.method.kioskId,
      pre_paid_price: 0,
      package_weight: tapinPackageTareGrams(input.products, input.method.packageWeightG),
      manual_id: input.manualId,
      has_insurance: false,
      content_type: input.method.contentType,
      products: input.products.map((product) => ({
        count: product.count,
        discount: jsonInteger(product.discountIrr, 'discount'),
        price: jsonInteger(product.priceIrr, 'price'),
        title: product.title,
        weight: product.weightG,
        product_id: null,
      })),
    });
    return {
      barcode: typeof entries['barcode'] === 'string' ? entries['barcode'] : '',
      orderId: String(safeInteger(entries['order_id'])),
      status: safeInteger(entries['status']),
    };
  }

  async bulkStatus(orderIds: string[]): Promise<TapinStatus[]> {
    if (!orderIds.length) return [];
    const entries = await this.post<unknown>('order/post/get-status/report/', {
      orders_id: orderIds.map((id) => jsonInteger(id, 'orderId')),
    });
    const list = Array.isArray(entries)
      ? entries
      : entries &&
          typeof entries === 'object' &&
          Array.isArray((entries as Record<string, unknown>)['list'])
        ? ((entries as Record<string, unknown>)['list'] as unknown[])
        : null;
    if (!list) throw new TapinError('InvalidResponse');
    return list.map((item) => {
      if (!item || typeof item !== 'object') throw new TapinError('InvalidResponse');
      const row = item as Record<string, unknown>;
      return {
        orderId: String(safeInteger(row['order_id'] ?? row['id'])),
        barcode: typeof row['barcode'] === 'string' ? row['barcode'] : null,
        status: safeInteger(row['status']),
      };
    });
  }

  async packingBoxes(): Promise<TapinBox[]> {
    const entries = await this.post<Record<string, unknown>>('order/post/packing-box/', {
      shop_id: this.config.shopId,
    });
    if (!Array.isArray(entries['list'])) throw new TapinError('InvalidResponse');
    return entries['list'].map((item) => {
      if (!item || typeof item !== 'object') throw new TapinError('InvalidResponse');
      const row = item as Record<string, unknown>;
      if (typeof row['title'] !== 'string') throw new TapinError('InvalidResponse');
      return {
        id: safeInteger(row['pk']),
        lengthCm: safeInteger(row['length']),
        widthCm: safeInteger(row['width']),
        heightCm: safeInteger(row['height']),
        title: row['title'],
      };
    });
  }

  async labelHtml(orderIds: string[]): Promise<string> {
    const entries = await this.post<unknown>('order/post/detail/label/', {
      shop_id: this.config.shopId,
      orders: orderIds.map((id) => jsonInteger(id, 'orderId')),
    });
    if (typeof entries === 'string') return entries;
    if (entries && typeof entries === 'object') {
      const row = entries as Record<string, unknown>;
      if (typeof row['html'] === 'string') return row['html'];
      if (typeof row['label'] === 'string') return row['label'];
    }
    throw new TapinError('InvalidResponse');
  }
}
