import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'kysely';

/** Owner-controlled correlated filter used by the paginated Order read. */
export function shipmentOrderFilter(query: string, status: string) {
  return sql`exists (select 1 from shipment shipment_filter
    where shipment_filter.order_id=commerce_order.id
      and (${status}='all' or ${status}='' or shipment_filter.status=${status})
      and (${query}='' or commerce_order.order_number ilike '%' || ${query} || '%'
        or coalesce(shipment_filter.tracking_code,'') ilike '%' || ${query} || '%'
        or coalesce(shipment_filter.provider_order_id,'') ilike '%' || ${query} || '%'))`;
}
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import * as checkout from '../checkout/application.js';
import { enqueueSms } from '../notification/sms-outbox.js';
import { mediaViews } from '../media/application.js';
import {
  TapinClient,
  TapinError,
  tapinReceiver,
  type TapinMethodConfig,
  type TapinProduct,
  type TapinReceiver,
  type TipaxMethodConfig,
} from './tapin.js';

type PricingMode = 'static' | 'provider';

type RuleRow = {
  rate_id: string;
  zone_id: string;
  zone_name: string;
  province: string;
  city: string | null;
  method_id: string;
  method_code: string;
  method_name: string;
  method_description: string | null;
  method_icon_media_asset_id: string | null;
  method_sort_order: number;
  tracking_enabled: boolean;
  eta_min_days: number;
  eta_max_days: number;
  pricing_mode: PricingMode;
  provider_code: string | null;
  provider_service_code: string | null;
  amount_irr: string;
  free_over_irr: string | null;
  status: 'active' | 'inactive';
  tapin_order_type: 0 | 1 | 3 | null;
  tapin_box_id: number | null;
  tapin_package_weight_g: number | null;
  tapin_register_type: 0 | 1 | 2 | null;
  tapin_content_type: 1 | 2 | 3 | 4 | null;
  tapin_pay_type: 0 | 1 | 2 | 3 | null;
  tapin_employee_code: number | null;
  tapin_kiosk_id: number | null;
  tipax_product_type_id: 1 | 2 | 3 | 4 | null;
  tipax_payment_type: 10 | 20 | null;
  tipax_service_type: 2 | 7 | null;
  tipax_delivery_type: 10 | 20 | null;
  tipax_pickup_type: 10 | 20 | null;
  tipax_register_type: 0 | 2 | null;
  tipax_package_weight_g: number | null;
  tipax_length_cm: number | null;
  tipax_width_cm: number | null;
  tipax_height_cm: number | null;
  tipax_enable_label_privacy: boolean | null;
};

function ruleView(row: RuleRow, icon: Schemas['MediaView'] | null): Schemas['ShippingRuleView'] {
  return {
    rateId: row.rate_id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    province: row.province,
    city: row.city,
    methodId: row.method_id,
    methodCode: row.method_code,
    methodName: row.method_name,
    methodDescription: row.method_description,
    methodIconMediaAssetId: row.method_icon_media_asset_id,
    methodIcon: icon,
    sortOrder: row.method_sort_order,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    pricingMode: row.pricing_mode,
    providerCode: row.provider_code === 'tapin' ? 'tapin' : null,
    providerServiceCode:
      row.provider_service_code === 'post' || row.provider_service_code === 'tipax'
        ? row.provider_service_code
        : null,
    amountIrr: String(row.amount_irr),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
    status: row.status,
    tapinOrderType: row.tapin_order_type,
    tapinBoxId: row.tapin_box_id,
    tapinPackageWeightG: row.tapin_package_weight_g,
    tapinRegisterType: row.tapin_register_type,
    tapinContentType: row.tapin_content_type,
    tapinPayType: row.tapin_pay_type,
    tapinEmployeeCode: row.tapin_employee_code,
    tapinKioskId: row.tapin_kiosk_id,
    tipaxProductTypeId: row.tipax_product_type_id,
    tipaxPaymentType: row.tipax_payment_type,
    tipaxServiceType: row.tipax_service_type,
    tipaxDeliveryType: row.tipax_delivery_type,
    tipaxPickupType: row.tipax_pickup_type,
    tipaxRegisterType: row.tipax_register_type,
    tipaxPackageWeightG: row.tipax_package_weight_g,
    tipaxLengthCm: row.tipax_length_cm,
    tipaxWidthCm: row.tipax_width_cm,
    tipaxHeightCm: row.tipax_height_cm,
    tipaxEnableLabelPrivacy: row.tipax_enable_label_privacy,
  };
}

async function mediaReady(tx: TransactionContext, id: string): Promise<boolean> {
  return (
    await sql<{
      ready: boolean;
    }>`select exists(select 1 from media_asset where id=${id} and state='ready') ready`.execute(tx)
  ).rows[0]!.ready;
}

async function replaceMethodIconHold(
  tx: TransactionContext,
  methodId: string,
  before: string | null,
  after: string | null,
): Promise<void> {
  if (before === after) return;
  if (before)
    await sql`select release_media_retention_hold(${before}::uuid,'shipping_method',${methodId}::uuid)`.execute(
      tx,
    );
  if (after)
    await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
    values(${randomUUID()},${after},'shipping_method',${methodId},'shipping.method.icon')
    on conflict(asset_id,owner_type,owner_id) do nothing`.execute(tx);
}

export async function listRules(
  tx: TransactionContext,
  origin: string,
): Promise<Schemas['ShippingRulePage']> {
  const rows = (
    await sql<RuleRow>`
    select r.id rate_id,z.id zone_id,z.name zone_name,l.province,l.city,
      m.id method_id,m.code method_code,m.name method_name,m.description method_description,
      m.icon_media_asset_id method_icon_media_asset_id,m.sort_order method_sort_order,
      m.tracking_enabled,m.eta_min_days,m.eta_max_days,m.pricing_mode,
      m.provider_code,m.provider_service_code,
      r.amount_irr::text,r.free_over_irr::text,r.status,
      t.order_type tapin_order_type,t.box_id tapin_box_id,t.package_weight_g tapin_package_weight_g,
      t.register_type tapin_register_type,t.content_type tapin_content_type,t.pay_type tapin_pay_type,
      t.employee_code tapin_employee_code,t.kiosk_id tapin_kiosk_id,
      x.product_type_id tipax_product_type_id,x.payment_type tipax_payment_type,
      x.service_type tipax_service_type,x.delivery_type tipax_delivery_type,
      x.pickup_type tipax_pickup_type,x.register_type tipax_register_type,
      x.package_weight_g tipax_package_weight_g,
      x.length_cm tipax_length_cm,x.width_cm tipax_width_cm,x.height_cm tipax_height_cm,
      x.enable_label_privacy tipax_enable_label_privacy
    from shipping_rate r join shipping_zone z on z.id=r.zone_id join shipping_method m on m.id=r.method_id
      join shipping_zone_location l on l.zone_id=z.id
      left join shipping_method_tapin_config t on t.method_id=m.id
      left join shipping_method_tipax_config x on x.method_id=m.id
    order by m.sort_order,z.name,m.name,l.province,l.city nulls first`.execute(tx)
  ).rows;
  const icons = await mediaViews(
    tx,
    [
      ...new Set(
        rows.flatMap((r) => (r.method_icon_media_asset_id ? [r.method_icon_media_asset_id] : [])),
      ),
    ],
    origin,
  );
  return {
    items: rows.map((row) =>
      ruleView(
        row,
        row.method_icon_media_asset_id ? (icons.get(row.method_icon_media_asset_id) ?? null) : null,
      ),
    ),
  };
}

type ProviderServiceRow = {
  provider_code: string;
  service_code: string;
  display_name: string;
  description: string | null;
  status: 'active' | 'inactive';
  sort_order: number;
  updated_at: Date;
};

function providerServiceView(row: ProviderServiceRow): Schemas['ShippingProviderServiceView'] {
  return {
    providerCode: row.provider_code,
    serviceCode: row.service_code,
    displayName: row.display_name,
    description: row.description,
    status: row.status,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listProviderServices(
  tx: TransactionContext,
): Promise<Schemas['ShippingProviderServicePage']> {
  const rows = (
    await sql<ProviderServiceRow>`
      select provider_code,service_code,display_name,description,status,sort_order,updated_at
      from shipping_provider_service
      order by sort_order,provider_code,service_code
    `.execute(tx)
  ).rows;
  return { items: rows.map(providerServiceView) };
}

export async function updateProviderServiceStatus(
  tx: TransactionContext,
  actor: Actor,
  providerCode: string,
  serviceCode: string,
  status: 'active' | 'inactive',
): Promise<Schemas['ShippingProviderServiceView']> {
  if (
    !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(providerCode) ||
    !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(serviceCode)
  )
    throw new DomainError('ValidationError');
  const row = (
    await sql<ProviderServiceRow>`
      update shipping_provider_service
      set status=${status},updated_at=now()
      where provider_code=${providerCode} and service_code=${serviceCode}
      returning provider_code,service_code,display_name,description,status,sort_order,updated_at
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  await audit(
    tx,
    actor,
    'shipping.provider-service.status',
    'ShippingProviderService',
    providerCode + ':' + serviceCode,
    ['status'],
    'Shipping provider service status',
  );
  return providerServiceView(row);
}

function postInput(
  input: Schemas['ShippingRuleWrite'],
  serviceCode: 'post' | 'tipax' | null,
): TapinMethodConfig | null {
  const values = [
    input.tapinOrderType,
    input.tapinBoxId,
    input.tapinPackageWeightG,
    input.tapinRegisterType,
    input.tapinContentType,
    input.tapinPayType,
    input.tapinEmployeeCode,
    input.tapinKioskId,
  ];
  if (serviceCode !== 'post') {
    if (values.some((value) => value !== null)) throw new DomainError('ValidationError');
    return null;
  }
  if (
    input.tapinOrderType === null ||
    input.tapinBoxId === null ||
    input.tapinPackageWeightG === null ||
    input.tapinRegisterType === null ||
    input.tapinContentType === null ||
    input.tapinPayType === null ||
    input.tapinEmployeeCode === null
  )
    throw new DomainError('ValidationError');
  return {
    orderType: input.tapinOrderType,
    boxId: input.tapinBoxId,
    packageWeightG: input.tapinPackageWeightG,
    registerType: input.tapinRegisterType,
    contentType: input.tapinContentType,
    payType: input.tapinPayType,
    employeeCode: input.tapinEmployeeCode,
    kioskId: input.tapinKioskId,
  };
}

function tipaxInput(
  input: Schemas['ShippingRuleWrite'],
  serviceCode: 'post' | 'tipax' | null,
): TipaxMethodConfig | null {
  const values = [
    input.tipaxProductTypeId,
    input.tipaxPaymentType,
    input.tipaxServiceType,
    input.tipaxDeliveryType,
    input.tipaxPickupType,
    input.tipaxRegisterType,
    input.tipaxPackageWeightG,
    input.tipaxLengthCm,
    input.tipaxWidthCm,
    input.tipaxHeightCm,
    input.tipaxEnableLabelPrivacy,
  ];
  if (serviceCode !== 'tipax') {
    if (values.some((value) => value !== null)) throw new DomainError('ValidationError');
    return null;
  }
  if (
    input.tipaxProductTypeId === null ||
    input.tipaxPaymentType === null ||
    input.tipaxServiceType === null ||
    input.tipaxDeliveryType === null ||
    input.tipaxPickupType === null ||
    input.tipaxRegisterType === null ||
    input.tipaxPackageWeightG === null ||
    input.tipaxLengthCm === null ||
    input.tipaxWidthCm === null ||
    input.tipaxHeightCm === null ||
    ![input.tipaxLengthCm, input.tipaxWidthCm, input.tipaxHeightCm].every(
      (n) => Number.isSafeInteger(n) && n >= 5 && n <= 200,
    ) ||
    input.tipaxEnableLabelPrivacy === null
  )
    throw new DomainError('ValidationError');
  return {
    productTypeId: input.tipaxProductTypeId,
    paymentType: input.tipaxPaymentType,
    serviceType: input.tipaxServiceType,
    deliveryType: input.tipaxDeliveryType,
    pickupType: input.tipaxPickupType,
    registerType: input.tipaxRegisterType,
    packageWeightG: input.tipaxPackageWeightG,
    lengthCm: input.tipaxLengthCm,
    widthCm: input.tipaxWidthCm,
    heightCm: input.tipaxHeightCm,
    enableLabelPrivacy: input.tipaxEnableLabelPrivacy,
  };
}

function providerSelection(input: Schemas['ShippingRuleWrite']) {
  if (input.pricingMode === 'static') {
    if (input.providerCode !== null || input.providerServiceCode !== null)
      throw new DomainError('ValidationError');
    return { providerCode: null, serviceCode: null, post: null, tipax: null };
  }
  if (
    input.providerCode !== 'tapin' ||
    (input.providerServiceCode !== 'post' && input.providerServiceCode !== 'tipax')
  )
    throw new DomainError('ValidationError');
  const serviceCode = input.providerServiceCode;
  return {
    providerCode: 'tapin' as const,
    serviceCode,
    post: postInput(input, serviceCode),
    tipax: tipaxInput(input, serviceCode),
  };
}

export async function upsertRule(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ShippingRuleWrite'],
  origin: string,
): Promise<Schemas['ShippingRuleView']> {
  const zoneName = input.zoneName.trim();
  const province = input.province.trim();
  const city = input.city?.trim() || null;
  const methodCode = input.methodCode.trim().toLowerCase();
  const methodName = input.methodName.trim();
  const provider = providerSelection(input);
  const requestedDescription =
    input.methodDescription === undefined ? undefined : input.methodDescription?.trim() || null;
  if (!zoneName || !province || !methodName || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(methodCode))
    throw new DomainError('ValidationError');
  if (requestedDescription && requestedDescription.length > 1000)
    throw new DomainError('ValidationError');
  if (input.etaMaxDays < input.etaMinDays) throw new DomainError('ValidationError');
  if (
    input.sortOrder !== undefined &&
    (!Number.isInteger(input.sortOrder) || input.sortOrder < 0 || input.sortOrder > 10000)
  )
    throw new DomainError('ValidationError');

  let zoneId = (
    await sql<{
      id: string;
    }>`select id from shipping_zone where name=${zoneName} for update`.execute(tx)
  ).rows[0]?.id;
  if (!zoneId) {
    zoneId = randomUUID();
    await sql`insert into shipping_zone(id,name) values(${zoneId},${zoneName})`.execute(tx);
  }
  await sql`insert into shipping_zone_location(id,zone_id,province,city)
    values(${randomUUID()},${zoneId},${province},${city}) on conflict do nothing`.execute(tx);

  const existing = (
    await sql<{
      id: string;
      description: string | null;
      icon_media_asset_id: string | null;
      sort_order: number;
    }>`select id,description,icon_media_asset_id,sort_order from shipping_method
       where code=${methodCode} for update`.execute(tx)
  ).rows[0];
  let methodId = existing?.id;
  const previousIcon = existing?.icon_media_asset_id ?? null;
  const nextIcon =
    input.methodIconMediaAssetId === undefined ? previousIcon : input.methodIconMediaAssetId;
  const nextDescription =
    requestedDescription === undefined ? (existing?.description ?? null) : requestedDescription;
  const nextSortOrder = input.sortOrder ?? existing?.sort_order ?? 0;
  if (nextIcon && !(await mediaReady(tx, nextIcon))) throw new DomainError('MediaNotReady');

  if (!methodId) {
    methodId = randomUUID();
    await sql`insert into shipping_method(
      id,code,name,description,icon_media_asset_id,sort_order,tracking_enabled,
      eta_min_days,eta_max_days,pricing_mode,provider_code,provider_service_code
    ) values(
      ${methodId},${methodCode},${methodName},${nextDescription},${nextIcon},${nextSortOrder},
      ${input.trackingEnabled},${input.etaMinDays},${input.etaMaxDays},${input.pricingMode},
      ${provider.providerCode},${provider.serviceCode}
    )`.execute(tx);
  } else {
    await sql`update shipping_method set
      name=${methodName},description=${nextDescription},icon_media_asset_id=${nextIcon},
      sort_order=${nextSortOrder},tracking_enabled=${input.trackingEnabled},
      eta_min_days=${input.etaMinDays},eta_max_days=${input.etaMaxDays},
      pricing_mode=${input.pricingMode},provider_code=${provider.providerCode},
      provider_service_code=${provider.serviceCode},status='active',updated_at=now()
      where id=${methodId}`.execute(tx);
  }

  if (provider.post) {
    await sql`insert into shipping_method_tapin_config(
      method_id,order_type,box_id,package_weight_g,register_type,content_type,
      pay_type,employee_code,kiosk_id
    ) values(
      ${methodId},${provider.post.orderType},${provider.post.boxId},${provider.post.packageWeightG},
      ${provider.post.registerType},${provider.post.contentType},${provider.post.payType},
      ${provider.post.employeeCode},${provider.post.kioskId}
    )
    on conflict(method_id) do update set
      order_type=excluded.order_type,box_id=excluded.box_id,
      package_weight_g=excluded.package_weight_g,register_type=excluded.register_type,
      content_type=excluded.content_type,pay_type=excluded.pay_type,
      employee_code=excluded.employee_code,kiosk_id=excluded.kiosk_id,updated_at=now()`.execute(tx);
  } else {
    await sql`delete from shipping_method_tapin_config where method_id=${methodId}`.execute(tx);
  }

  if (provider.tipax) {
    await sql`insert into shipping_method_tipax_config(
      method_id,product_type_id,payment_type,service_type,delivery_type,pickup_type,
      register_type,package_weight_g,enable_label_privacy,length_cm,width_cm,height_cm
    ) values(
      ${methodId},${provider.tipax.productTypeId},${provider.tipax.paymentType},
      ${provider.tipax.serviceType},${provider.tipax.deliveryType},${provider.tipax.pickupType},
      ${provider.tipax.registerType},${provider.tipax.packageWeightG},
      ${provider.tipax.enableLabelPrivacy},${provider.tipax.lengthCm},
      ${provider.tipax.widthCm},${provider.tipax.heightCm}
    )
    on conflict(method_id) do update set
      product_type_id=excluded.product_type_id,payment_type=excluded.payment_type,
      service_type=excluded.service_type,delivery_type=excluded.delivery_type,
      pickup_type=excluded.pickup_type,register_type=excluded.register_type,
      package_weight_g=excluded.package_weight_g,
      enable_label_privacy=excluded.enable_label_privacy,
      length_cm=excluded.length_cm,width_cm=excluded.width_cm,
      height_cm=excluded.height_cm,updated_at=now()`.execute(tx);
  } else {
    await sql`delete from shipping_method_tipax_config where method_id=${methodId}`.execute(tx);
  }

  await replaceMethodIconHold(tx, methodId, previousIcon, nextIcon);
  const amountIrr = input.pricingMode === 'provider' ? '0' : input.amountIrr;
  const rateId = (
    await sql<{ id: string }>`insert into shipping_rate(
      id,zone_id,method_id,amount_irr,free_over_irr,status
    ) values(
      ${randomUUID()},${zoneId},${methodId},${amountIrr},${input.freeOverIrr},${input.status}
    )
    on conflict(zone_id,method_id) do update set
      amount_irr=excluded.amount_irr,free_over_irr=excluded.free_over_irr,
      status=excluded.status,updated_at=now()
    returning id`.execute(tx)
  ).rows[0]!.id;

  await audit(
    tx,
    actor,
    'shipping.rule.upsert',
    'ShippingRate',
    rateId,
    ['rule', 'method.presentation', 'method.provider'],
    'Shipping config',
  );
  const rule = (await listRules(tx, origin)).items.find(
    (item) => item.rateId === rateId && item.province === province && item.city === city,
  );
  if (!rule) throw new DomainError('ResourceNotFound');
  return rule;
}

type OptionRow = {
  rate_id: string;
  method_id: string;
  method_code: string;
  method_name: string;
  method_description: string | null;
  method_icon_media_asset_id: string | null;
  method_sort_order: number;
  tracking_enabled: boolean;
  eta_min_days: number;
  eta_max_days: number;
  pricing_mode: PricingMode;
  provider_code: string | null;
  provider_service_code: string | null;
  amount_irr: string;
  free_over_irr: string | null;
  rate_updated_at: Date;
  method_updated_at: Date;
  tapin_order_type: 0 | 1 | 3 | null;
  tapin_box_id: number | null;
  tapin_package_weight_g: number | null;
  tapin_register_type: 0 | 1 | 2 | null;
  tapin_content_type: 1 | 2 | 3 | 4 | null;
  tapin_pay_type: 0 | 1 | 2 | 3 | null;
  tapin_employee_code: number | null;
  tapin_kiosk_id: number | null;
  tapin_updated_at: Date | null;
  tipax_product_type_id: 1 | 2 | 3 | 4 | null;
  tipax_payment_type: 10 | 20 | null;
  tipax_service_type: 2 | 7 | null;
  tipax_delivery_type: 10 | 20 | null;
  tipax_pickup_type: 10 | 20 | null;
  tipax_register_type: 0 | 2 | null;
  tipax_package_weight_g: number | null;
  tipax_length_cm: number | null;
  tipax_width_cm: number | null;
  tipax_height_cm: number | null;
  tipax_enable_label_privacy: boolean | null;
  tipax_updated_at: Date | null;
};

async function optionRows(
  tx: TransactionContext,
  province: string,
  city: string,
  rateId?: string,
  prioritizeManualReview = false,
): Promise<OptionRow[]> {
  return (
    await sql<OptionRow>`select
      rate_id,method_id,method_code,method_name,method_description,method_icon_media_asset_id,
      method_sort_order,tracking_enabled,eta_min_days,eta_max_days,pricing_mode,
      provider_code,provider_service_code,amount_irr,free_over_irr,rate_updated_at,method_updated_at,
      tapin_order_type,tapin_box_id,tapin_package_weight_g,tapin_register_type,
      tapin_content_type,tapin_pay_type,tapin_employee_code,tapin_kiosk_id,tapin_updated_at,
      tipax_product_type_id,tipax_payment_type,tipax_service_type,tipax_delivery_type,
      tipax_pickup_type,tipax_register_type,tipax_package_weight_g,
      tipax_length_cm,tipax_width_cm,tipax_height_cm,
      tipax_enable_label_privacy,tipax_updated_at
    from (
      select distinct on (r.id)
        r.id rate_id,m.id method_id,m.code method_code,m.name method_name,
        m.description method_description,m.icon_media_asset_id method_icon_media_asset_id,
        m.sort_order method_sort_order,m.tracking_enabled,m.eta_min_days,m.eta_max_days,
        m.pricing_mode,m.provider_code,m.provider_service_code,
        r.amount_irr::text amount_irr,r.free_over_irr::text free_over_irr,
        r.updated_at rate_updated_at,m.updated_at method_updated_at,
        t.order_type tapin_order_type,t.box_id tapin_box_id,
        t.package_weight_g tapin_package_weight_g,t.register_type tapin_register_type,
        t.content_type tapin_content_type,t.pay_type tapin_pay_type,
        t.employee_code tapin_employee_code,t.kiosk_id tapin_kiosk_id,t.updated_at tapin_updated_at,
        x.product_type_id tipax_product_type_id,x.payment_type tipax_payment_type,
        x.service_type tipax_service_type,x.delivery_type tipax_delivery_type,
        x.pickup_type tipax_pickup_type,x.register_type tipax_register_type,
        x.package_weight_g tipax_package_weight_g,x.length_cm tipax_length_cm,
        x.width_cm tipax_width_cm,x.height_cm tipax_height_cm,
        x.enable_label_privacy tipax_enable_label_privacy,
        x.updated_at tipax_updated_at
      from shipping_rate r
      join shipping_zone z on z.id=r.zone_id
      join shipping_method m on m.id=r.method_id
      join shipping_zone_location l on l.zone_id=z.id
      left join shipping_method_tapin_config t on t.method_id=m.id
      left join shipping_method_tipax_config x on x.method_id=m.id
      where z.status='active' and m.status='active' and r.status='active'
        and (
          m.pricing_mode='static'
          or exists(
            select 1 from shipping_provider_service service
            where service.provider_code=m.provider_code
              and service.service_code=m.provider_service_code
              and service.status='active'
          )
        )
        and l.province=${province} and (l.city is null or l.city=${city})
        and (r.valid_from is null or r.valid_from<=now())
        and (r.valid_to is null or r.valid_to>now())
        and (${rateId ?? null}::uuid is null or r.id=${rateId ?? null}::uuid)
      order by r.id,(l.city is not null) desc
    ) eligible
    -- A legacy weightless quote must retain one manual-review choice even when
    -- more than 100 other rates match the address.
    order by
      case when ${prioritizeManualReview}::boolean and method_code='manual_weight_review'
        then 0 else 1 end,
      method_sort_order,method_name,rate_id
    limit 100`.execute(tx)
  ).rows;
}

function postMethodConfig(row: OptionRow): TapinMethodConfig {
  if (
    row.tapin_order_type === null ||
    row.tapin_box_id === null ||
    row.tapin_package_weight_g === null ||
    row.tapin_register_type === null ||
    row.tapin_content_type === null ||
    row.tapin_pay_type === null ||
    row.tapin_employee_code === null
  )
    throw new DomainError('Conflict', { reasonCode: 'ShippingProviderConfigIncomplete' });
  return {
    orderType: row.tapin_order_type,
    boxId: row.tapin_box_id,
    packageWeightG: row.tapin_package_weight_g,
    registerType: row.tapin_register_type,
    contentType: row.tapin_content_type,
    payType: row.tapin_pay_type,
    employeeCode: row.tapin_employee_code,
    kioskId: row.tapin_kiosk_id,
  };
}

function tipaxMethodConfig(row: OptionRow): TipaxMethodConfig {
  if (
    row.tipax_product_type_id === null ||
    row.tipax_payment_type === null ||
    row.tipax_service_type === null ||
    row.tipax_delivery_type === null ||
    row.tipax_pickup_type === null ||
    row.tipax_register_type === null ||
    row.tipax_package_weight_g === null ||
    row.tipax_length_cm === null ||
    row.tipax_width_cm === null ||
    row.tipax_height_cm === null ||
    row.tipax_enable_label_privacy === null
  )
    throw new DomainError('Conflict', { reasonCode: 'ShippingProviderConfigIncomplete' });
  return {
    productTypeId: row.tipax_product_type_id,
    paymentType: row.tipax_payment_type,
    serviceType: row.tipax_service_type,
    deliveryType: row.tipax_delivery_type,
    pickupType: row.tipax_pickup_type,
    registerType: row.tipax_register_type,
    packageWeightG: row.tipax_package_weight_g,
    lengthCm: row.tipax_length_cm,
    widthCm: row.tipax_width_cm,
    heightCm: row.tipax_height_cm,
    enableLabelPrivacy: row.tipax_enable_label_privacy,
  };
}

function optionFingerprint(row: OptionRow): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        rateId: row.rate_id,
        methodId: row.method_id,
        pricingMode: row.pricing_mode,
        providerCode: row.provider_code,
        providerServiceCode: row.provider_service_code,
        amountIrr: row.amount_irr,
        freeOverIrr: row.free_over_irr,
        rateUpdatedAt: row.rate_updated_at.toISOString(),
        methodUpdatedAt: row.method_updated_at.toISOString(),
        tapinOrderType: row.tapin_order_type,
        tapinBoxId: row.tapin_box_id,
        tapinPackageWeightG: row.tapin_package_weight_g,
        tapinRegisterType: row.tapin_register_type,
        tapinContentType: row.tapin_content_type,
        tapinPayType: row.tapin_pay_type,
        tapinEmployeeCode: row.tapin_employee_code,
        tapinKioskId: row.tapin_kiosk_id,
        tapinUpdatedAt: row.tapin_updated_at?.toISOString() ?? null,
        tipaxProductTypeId: row.tipax_product_type_id,
        tipaxPaymentType: row.tipax_payment_type,
        tipaxServiceType: row.tipax_service_type,
        tipaxDeliveryType: row.tipax_delivery_type,
        tipaxPickupType: row.tipax_pickup_type,
        tipaxRegisterType: row.tipax_register_type,
        tipaxPackageWeightG: row.tipax_package_weight_g,
        tipaxLengthCm: row.tipax_length_cm,
        tipaxWidthCm: row.tipax_width_cm,
        tipaxHeightCm: row.tipax_height_cm,
        tipaxEnableLabelPrivacy: row.tipax_enable_label_privacy,
        tipaxUpdatedAt: row.tipax_updated_at?.toISOString() ?? null,
      }),
    )
    .digest('base64url');
}

function optionView(
  row: OptionRow,
  subtotalIrr: string,
  icon: Schemas['MediaView'] | null,
  providerCostIrr?: string,
): Schemas['ShippingOptionView'] {
  const subtotal = BigInt(subtotalIrr);
  const freeOver = row.free_over_irr === null ? null : BigInt(row.free_over_irr);
  const baseAmount =
    row.pricing_mode === 'provider'
      ? BigInt(
          providerCostIrr ??
            (() => {
              throw new DomainError('ServiceUnavailable');
            })(),
        )
      : BigInt(row.amount_irr);
  const amount = freeOver !== null && subtotal >= freeOver ? 0n : baseAmount;
  return {
    rateId: row.rate_id,
    methodId: row.method_id,
    code: row.method_code,
    name: row.method_name,
    description: row.method_description,
    icon,
    sortOrder: row.method_sort_order,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    amountIrr: amount.toString(),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
    pricingSource: row.pricing_mode === 'provider' ? 'tapin' : 'static',
  };
}

async function optionMedia(
  tx: TransactionContext,
  rows: OptionRow[],
  origin: string,
): Promise<Map<string, Schemas['MediaView']>> {
  return mediaViews(
    tx,
    [
      ...new Set(
        rows.flatMap((row) =>
          row.method_icon_media_asset_id ? [row.method_icon_media_asset_id] : [],
        ),
      ),
    ],
    origin,
  );
}

type PreparedOptions = {
  subtotalIrr: string;
  rows: OptionRow[];
  icons: Map<string, Schemas['MediaView']>;
  receiver: TapinReceiver | null;
  providerLocation: { provinceCode: number; cityCode: number } | null;
  tipaxLocation: { provinceCode: number; cityCode: number } | null;
  products: TapinProduct[] | null;
  coordinates: { latitude: number; longitude: number } | null;
  providerIssue: 'address' | 'coordinates' | 'weight' | 'unsupported' | null;
};

export type ResolvedShippingOption = {
  option: Schemas['ShippingOptionView'];
  configFingerprint: string;
  provider: checkout.ShippingSelectionSnapshot['provider'] | null;
};

/**
 * Multiple active geographic zones can match one delivery address. Collapse only
 * the zero-price *manual review* fallback, never distinct carrier/rate offers.
 * prepareSelection still resolves the selected rate ID authoritatively.
 */
export function eligibleShippingRows(rows: OptionRow[], missingWeight: boolean): OptionRow[] {
  let hasManualReview = false;
  return rows.filter((row) => {
    if (row.method_code !== 'manual_weight_review') return true;
    if (!missingWeight || hasManualReview) return false;
    hasManualReview = true;
    return true;
  });
}

export async function prepareOptions(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  origin: string,
  rateId?: string,
): Promise<PreparedOptions> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId);
  const missingWeight =
    (
      await sql<{ required: boolean }>`
      select exists(
        select 1 from checkout_quote_line
        where quote_id=${attempt.quote.id}
          and (shipping_weight_g is null or shipping_weight_g<=0)
      ) required
    `.execute(tx)
    ).rows[0]?.required ?? false;
  // The manual option is visible only when a quote contains legacy missing weights.
  // It is a real persisted static method, not a guessed Tapin shipping price.
  const rows = eligibleShippingRows(
    await optionRows(tx, attempt.address.province, attempt.address.city, rateId, missingWeight),
    missingWeight,
  );
  const icons = await optionMedia(tx, rows, origin);
  if (!rows.some((row) => row.pricing_mode === 'provider'))
    return {
      subtotalIrr: attempt.quote.subtotalIrr,
      rows,
      icons,
      receiver: null,
      providerLocation: null,
      tipaxLocation: null,
      products: null,
      coordinates: null,
      providerIssue: null,
    };

  const providerLocation =
    (
      await sql<{ province_code: number; city_code: number }>`
    select pm.tapin_province_code province_code,cm.tapin_city_code city_code
    from checkout_attempt a
    join tapin_geo_province_map pm on pm.province_id=a.province_id
    join tapin_geo_city_map cm on cm.city_id=a.city_id and cm.province_id=a.province_id
    where a.id=${attemptId}
  `.execute(tx)
    ).rows[0] ?? null;
  const tipaxLocation =
    (
      await sql<{ province_code: number; city_code: number }>`
      select m.provider_province_pk province_code,m.provider_city_pk city_code
      from checkout_attempt a
      join tipax_geo_city_map m on m.city_id=a.city_id
      where a.id=${attemptId}
    `.execute(tx)
    ).rows[0] ?? null;
  let receiver: TapinReceiver | null = null;
  let providerIssue: PreparedOptions['providerIssue'] = null;
  try {
    if (!attempt.guestName || !attempt.phone) throw new Error('recipient');
    receiver = tapinReceiver({
      name: attempt.guestName,
      mobile: attempt.phone,
      email: attempt.email,
      province: attempt.address.province,
      city: attempt.address.city,
      addressLine1: attempt.address.addressLine1,
      addressLine2: attempt.address.addressLine2,
      postalCode: attempt.address.postalCode,
    });
  } catch {
    providerIssue = 'address';
  }

  const lineRows = (
    await sql<{
      title: string;
      quantity: number;
      unit_selling_irr: string;
      shipping_weight_g: number | null;
    }>`select title,quantity,unit_selling_irr::text,shipping_weight_g
       from checkout_quote_line where quote_id=${attempt.quote.id} order by position,id`.execute(tx)
  ).rows;
  let products: TapinProduct[] | null = null;
  if (lineRows.some((line) => line.shipping_weight_g === null || line.shipping_weight_g <= 0)) {
    providerIssue = providerIssue ?? 'weight';
  } else {
    products = lineRows.map((line) => ({
      count: line.quantity,
      discountIrr: '0',
      priceIrr: line.unit_selling_irr,
      title: line.title,
      weightG: line.shipping_weight_g!,
    }));
  }
  return {
    subtotalIrr: attempt.quote.subtotalIrr,
    rows,
    icons,
    receiver,
    providerLocation: providerLocation
      ? { provinceCode: providerLocation.province_code, cityCode: providerLocation.city_code }
      : null,
    tipaxLocation: tipaxLocation
      ? { provinceCode: tipaxLocation.province_code, cityCode: tipaxLocation.city_code }
      : null,
    products,
    coordinates:
      attempt.address.latitude !== null && attempt.address.longitude !== null
        ? { latitude: attempt.address.latitude, longitude: attempt.address.longitude }
        : null,
    providerIssue,
  };
}

export async function quotePreparedOptions(
  prepared: PreparedOptions,
  tapin: TapinClient | null,
): Promise<ResolvedShippingOption[]> {
  const result: ResolvedShippingOption[] = [];
  let providerUnavailable = false;
  let tipaxMinimumValueRejected = false;
  for (const row of prepared.rows) {
    const icon = row.method_icon_media_asset_id
      ? (prepared.icons.get(row.method_icon_media_asset_id) ?? null)
      : null;
    if (row.pricing_mode === 'static') {
      result.push({
        option: optionView(row, prepared.subtotalIrr, icon),
        configFingerprint: optionFingerprint(row),
        provider: null,
      });
      continue;
    }
    if (!tapin || !prepared.receiver || !prepared.products) {
      providerUnavailable ||= !tapin;
      continue;
    }
    try {
      if (row.provider_code !== 'tapin') continue;
      if (row.provider_service_code === 'post') {
        if (!prepared.providerLocation) {
          prepared.providerIssue = prepared.providerIssue ?? 'unsupported';
          continue;
        }
        const config = postMethodConfig(row);
        const quote = await tapin.checkPrice({
          receiver: prepared.receiver,
          method: config,
          products: prepared.products,
          provinceCode: prepared.providerLocation.provinceCode,
          cityCode: prepared.providerLocation.cityCode,
        });
        result.push({
          option: optionView(row, prepared.subtotalIrr, icon, quote.totalPriceIrr),
          configFingerprint: optionFingerprint(row),
          provider: {
            code: 'tapin',
            serviceCode: 'post',
            costIrr: quote.totalPriceIrr,
            provinceCode: quote.provinceCode,
            cityCode: quote.cityCode,
            orderType: config.orderType,
            boxId: config.boxId,
            packageWeightG: config.packageWeightG,
            registerType: config.registerType,
            contentType: config.contentType,
            payType: config.payType,
            employeeCode: config.employeeCode,
            kioskId: config.kioskId,
          },
        });
        continue;
      }
      if (row.provider_service_code === 'tipax') {
        if (!prepared.tipaxLocation) {
          prepared.providerIssue = prepared.providerIssue ?? 'unsupported';
          continue;
        }
        if (!prepared.coordinates) {
          prepared.providerIssue = prepared.providerIssue ?? 'coordinates';
          continue;
        }
        const config = tipaxMethodConfig(row);
        const quote = await tapin.checkTipaxPrice({
          method: config,
          products: prepared.products,
          provinceCode: prepared.tipaxLocation.provinceCode,
          cityCode: prepared.tipaxLocation.cityCode,
        });
        result.push({
          option: optionView(row, prepared.subtotalIrr, icon, quote.totalPriceIrr),
          configFingerprint: optionFingerprint(row),
          provider: {
            code: 'tapin',
            serviceCode: 'tipax',
            costIrr: quote.totalPriceIrr,
            provinceCode: prepared.tipaxLocation.provinceCode,
            cityCode: prepared.tipaxLocation.cityCode,
            metadata: {
              ...config,
              latitude: prepared.coordinates.latitude,
              longitude: prepared.coordinates.longitude,
            },
          },
        });
      }
    } catch (error) {
      if (error instanceof TapinError && error.code === 'Rejected') {
        if (row.provider_service_code === 'tipax' && error.providerIssue === 'MinimumProductValue')
          tipaxMinimumValueRejected = true;
        continue;
      }
      providerUnavailable = true;
    }
  }
  // Surface actionable checkout input errors before provider transport failures.
  // A disabled provider must not conceal an unsupported city or missing weight.
  if (!result.length && tipaxMinimumValueRejected)
    throw new DomainError('Conflict', { reasonCode: 'ShippingMinimumProductValue' });
  if (!result.length && prepared.providerIssue)
    throw new DomainError('Conflict', {
      reasonCode:
        prepared.providerIssue === 'address'
          ? 'ShippingPostalCodeRequired'
          : prepared.providerIssue === 'coordinates'
            ? 'ShippingCoordinatesRequired'
            : prepared.providerIssue === 'unsupported'
              ? 'ShippingDestinationUnsupported'
              : 'ShippingProductWeightMissing',
    });
  if (!result.length && providerUnavailable) throw new DomainError('ServiceUnavailable');
  return result;
}

export async function listOptions(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  origin: string,
  tapin: TapinClient | null = null,
): Promise<Schemas['ShippingOptionPage']> {
  const prepared = await prepareOptions(tx, key, token, attemptId, origin);
  return { items: (await quotePreparedOptions(prepared, tapin)).map((item) => item.option) };
}

export async function prepareSelection(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  origin: string,
  rateId: string,
): Promise<PreparedOptions> {
  const prepared = await prepareOptions(tx, key, token, attemptId, origin, rateId);
  if (prepared.rows.length !== 1) throw new DomainError('ResourceNotFound');
  return prepared;
}

export async function quoteSelection(
  prepared: PreparedOptions,
  tapin: TapinClient | null,
  quotedAmountIrr: string,
): Promise<ResolvedShippingOption> {
  const options = await quotePreparedOptions(prepared, tapin);
  const resolved = options[0];
  if (!resolved) throw new DomainError('Conflict', { reasonCode: 'ShippingMethodUnavailable' });
  if (resolved.option.amountIrr !== quotedAmountIrr)
    throw new DomainError('PreconditionFailed', {
      currentShippingAmountIrr: resolved.option.amountIrr,
    });
  return resolved;
}

export async function commitSelection(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expected: string | undefined,
  resolvedOption: ResolvedShippingOption,
  taxBps: number,
): Promise<Schemas['ShippingSelectionResult']> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId);
  requireVersion(attempt.version, expected);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });
  const row = (
    await optionRows(
      tx,
      attempt.address.province,
      attempt.address.city,
      resolvedOption.option.rateId,
    )
  )[0];
  if (!row || optionFingerprint(row) !== resolvedOption.configFingerprint)
    throw new DomainError('PreconditionFailed');

  const taxable = BigInt(attempt.quote.subtotalIrr) - BigInt(attempt.quote.discountIrr);
  const tax = ((taxable < 0n ? 0n : taxable) * BigInt(taxBps) + 5000n) / 10000n;
  const resolved = await checkout.resolveCheckoutDelivery(
    tx,
    attemptId,
    resolvedOption.option.amountIrr,
    tax.toString(),
    {
      rateId: row.rate_id,
      methodId: row.method_id,
      methodCode: row.method_code,
      methodName: row.method_name,
      methodDescription: row.method_description,
      etaMinDays: row.eta_min_days,
      etaMaxDays: row.eta_max_days,
      ...(resolvedOption.provider ? { provider: resolvedOption.provider } : {}),
    },
  );
  return {
    option: resolvedOption.option,
    quoteId: resolved.quoteId,
    attemptVersion: resolved.attemptVersion,
    totalIrr: resolved.totalIrr,
  };
}

type ShipmentRow = {
  id: string;
  version: string;
  status: Schemas['ShipmentView']['status'];
  method_code: string;
  method_name: string;
  tracking_code: string | null;
  carrier_reference: string | null;
  provider_code: string | null;
  provider_order_id: string | null;
  provider_status_code: number | null;
  registration_state: Schemas['ShipmentView']['registrationState'];
  shipped_at: Date | null;
  delivered_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

function shipmentView(row: ShipmentRow): Schemas['ShipmentView'] {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    methodCode: row.method_code,
    methodName: row.method_name,
    trackingCode: row.tracking_code,
    carrierReference: row.carrier_reference,
    providerCode: row.provider_code,
    providerOrderId: row.provider_order_id,
    providerStatusCode: row.provider_status_code,
    registrationState: row.registration_state,
    shippedAt: row.shipped_at?.toISOString() ?? null,
    deliveredAt: row.delivered_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function findShipment(
  tx: TransactionContext,
  orderId: string,
): Promise<Schemas['ShipmentView'] | null> {
  const row = (
    await sql<ShipmentRow>`
      select id,version::text,status,method_code,method_name,tracking_code,carrier_reference,
        provider_code,provider_order_id,provider_status_code,registration_state,
        shipped_at,delivered_at,created_at,updated_at
      from shipment where order_id=${orderId}
    `.execute(tx)
  ).rows[0];
  return row ? shipmentView(row) : null;
}

export async function getShipment(
  tx: TransactionContext,
  orderId: string,
): Promise<Schemas['ShipmentView']> {
  const shipment = await findShipment(tx, orderId);
  if (!shipment) throw new DomainError('ResourceNotFound');
  return shipment;
}

export async function updateShipment(
  tx: TransactionContext,
  actor: Actor,
  orderId: string,
  expected: string | undefined,
  input: Schemas['ShipmentPatch'],
): Promise<Schemas['ShipmentView']> {
  const current = await getShipment(tx, orderId);
  requireVersion(current.version, expected);
  const allowed: Record<
    Schemas['ShipmentView']['status'],
    readonly Schemas['ShipmentView']['status'][]
  > = {
    pending: ['ready', 'cancelled', 'failed'],
    ready: ['shipped', 'cancelled', 'failed'],
    shipped: ['delivered', 'failed'],
    delivered: [],
    failed: ['ready', 'cancelled'],
    cancelled: [],
  };
  if (input.status !== current.status && !allowed[current.status].includes(input.status))
    throw new DomainError('InvalidStateTransition');
  const next = (
    await sql<ShipmentRow>`
      update shipment
      set status=${input.status},
        tracking_code=${input.trackingCode?.trim() || null},
        carrier_reference=${input.carrierReference?.trim() || null},
        shipped_at=case when ${input.status}='shipped' then coalesce(shipped_at,now()) else shipped_at end,
        delivered_at=case when ${input.status}='delivered' then coalesce(delivered_at,now()) else delivered_at end,
        version=version+1,updated_at=now()
      where order_id=${orderId}
      returning id,version::text,status,method_code,method_name,tracking_code,carrier_reference,
        provider_code,provider_order_id,provider_status_code,registration_state,
        shipped_at,delivered_at,created_at,updated_at
    `.execute(tx)
  ).rows[0]!;
  if (input.status !== current.status) {
    const eventId = randomUUID();
    await sql`
      insert into shipment_event(id,shipment_id,from_status,to_status,reason)
      values(${eventId},${next.id},${current.status},${input.status},${input.reason})
    `.execute(tx);
    if (input.status === 'shipped' || input.status === 'delivered')
      await enqueueSms(
        tx,
        input.status === 'shipped' ? 'shipping_dispatched' : 'order_delivered',
        'shipment',
        eventId,
      );
  }
  await audit(tx, actor, 'shipment.update', 'Shipment', next.id, ['shipment'], input.reason);
  return shipmentView(next);
}
