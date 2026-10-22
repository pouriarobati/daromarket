import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  readTransaction,
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import { createNotification } from '../notification/application.js';
import { enqueueSms } from '../notification/sms-outbox.js';
import {
  TapinClient,
  TapinError,
  tapinReceiver,
  type TapinMethodConfig,
  type TapinProduct,
  type TapinRegistration,
  type TipaxMethodConfig,
} from './tapin.js';

type ShipmentStatus = 'pending' | 'ready' | 'shipped' | 'delivered' | 'failed' | 'cancelled';

type RegistrationRow = {
  shipment_id: string;
  order_id: string;
  order_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  delivery_province: string;
  delivery_city: string;
  delivery_address_line1: string;
  delivery_address_line2: string | null;
  delivery_postal_code: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  provider_service_code: 'post' | 'tipax';
  provider_province_code: number;
  provider_city_code: number;
  provider_order_type: number | null;
  provider_box_id: number | null;
  provider_package_weight_g: number | null;
  provider_register_type: number | null;
  provider_content_type: number | null;
  provider_pay_type: number | null;
  provider_employee_code: number | null;
  provider_kiosk_id: number | null;
  provider_metadata: unknown;
  registration_attempts: number;
};

type RegistrationJob = RegistrationRow & { products: TapinProduct[] };

function postMethodConfig(row: RegistrationRow): TapinMethodConfig {
  if (
    row.provider_order_type === null ||
    row.provider_box_id === null ||
    row.provider_package_weight_g === null ||
    row.provider_register_type === null ||
    row.provider_content_type === null ||
    row.provider_pay_type === null ||
    row.provider_employee_code === null
  )
    throw new TapinError('InvalidResponse');
  return {
    orderType: row.provider_order_type as TapinMethodConfig['orderType'],
    boxId: row.provider_box_id,
    packageWeightG: row.provider_package_weight_g,
    registerType: row.provider_register_type as TapinMethodConfig['registerType'],
    contentType: row.provider_content_type as TapinMethodConfig['contentType'],
    payType: row.provider_pay_type as TapinMethodConfig['payType'],
    employeeCode: row.provider_employee_code,
    kioskId: row.provider_kiosk_id,
  };
}

function tipaxMethodConfig(value: unknown): TipaxMethodConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new TapinError('InvalidResponse');
  const row = value as Record<string, unknown>;
  const config = {
    productTypeId: row['productTypeId'],
    paymentType: row['paymentType'],
    serviceType: row['serviceType'],
    deliveryType: row['deliveryType'],
    pickupType: row['pickupType'],
    registerType: row['registerType'],
    packageWeightG: row['packageWeightG'],
    lengthCm: row['lengthCm'],
    widthCm: row['widthCm'],
    heightCm: row['heightCm'],
    enableLabelPrivacy: row['enableLabelPrivacy'],
  };
  if (
    ![1, 2, 3, 4].includes(config.productTypeId as number) ||
    ![10, 20].includes(config.paymentType as number) ||
    ![2, 7].includes(config.serviceType as number) ||
    ![10, 20].includes(config.deliveryType as number) ||
    ![10, 20].includes(config.pickupType as number) ||
    ![0, 2].includes(config.registerType as number) ||
    typeof config.packageWeightG !== 'number' ||
    !Number.isInteger(config.packageWeightG) ||
    config.packageWeightG < 0 ||
    config.packageWeightG > 5000 ||
    ![config.lengthCm, config.widthCm, config.heightCm].every(
      (n) => Number.isSafeInteger(n) && (n as number) >= 5 && (n as number) <= 200,
    ) ||
    typeof config.enableLabelPrivacy !== 'boolean'
  )
    throw new TapinError('InvalidResponse');
  return config as TipaxMethodConfig;
}

function mapPostStatus(providerStatus: number, current: ShipmentStatus): ShipmentStatus {
  if (providerStatus === 7) return 'delivered';
  if ([5, 13, 14, 15, 16, 17].includes(providerStatus)) return 'shipped';
  if ([1, 2, 50, 100, 101, 103].includes(providerStatus))
    return current === 'pending' ? 'ready' : current;
  if ([6, 9, 12, 18].includes(providerStatus)) return 'failed';
  if (providerStatus === 80) return 'cancelled';
  return current;
}

function mapTipaxStatus(providerStatus: number, current: ShipmentStatus): ShipmentStatus {
  if (providerStatus === 3) return 'delivered';
  if (providerStatus === 7) return 'shipped';
  if ([0, 1, 2, 8, 50, 60, 100].includes(providerStatus))
    return current === 'pending' ? 'ready' : current;
  if ([5, 6].includes(providerStatus)) return 'failed';
  if ([4, 80].includes(providerStatus)) return 'cancelled';
  return current;
}

function fulfillmentFor(
  status: ShipmentStatus,
): 'unfulfilled' | 'processing' | 'shipped' | 'delivered' | 'cancelled' {
  if (status === 'ready') return 'processing';
  if (status === 'shipped') return 'shipped';
  if (status === 'delivered') return 'delivered';
  if (status === 'cancelled') return 'cancelled';
  return 'unfulfilled';
}

/** An expired lease may mean the carrier created a shipment before the worker crashed.
 * Never automatically issue a second carrier registration for that order.
 */
async function quarantineExpiredRegistrations(db: Database): Promise<void> {
  await writeTransaction(db, async (tx) => {
    const rows = (
      await sql<{ id: string; order_id: string }>`
        select id,order_id from shipment
        where provider_code='tapin'
          and registration_state='registering'
          and provider_order_id is null
          and registration_lease_until < now()
        for update skip locked
        limit 25
      `.execute(tx)
    ).rows;
    for (const row of rows) {
      await sql`
        update shipment
        set registration_state='failed',
            registration_error_code='TapinRegistrationOutcomeUnknown',
            registration_next_attempt_at=null,
            registration_lease_until=null,
            updated_at=now()
        where id=${row.id}
      `.execute(tx);
      await createNotification(tx, {
        dedupeKey: 'tapin-registration-uncertain:' + row.id,
        severity: 'error',
        title: 'نتیجه ثبت مرسوله نامشخص است',
        body: 'قبل از هر تلاش مجدد، سفارش را در Tapin/Tipax با شناسه سفارش تطبیق دهید.',
        audienceCapability: 'order.transition',
        resourceType: 'Order',
        resourceId: row.order_id,
      });
    }
  });
}

/** null: nothing is due; 'skipped': a due shipment was failed without contacting the carrier. */
async function claimRegistration(db: Database): Promise<RegistrationJob | 'skipped' | null> {
  return writeTransaction(db, async (tx) => {
    const row = (
      await sql<RegistrationRow>`
        select
          s.id shipment_id,o.id order_id,o.order_number,o.customer_name,o.customer_phone,o.customer_email,
          o.delivery_province,o.delivery_city,o.delivery_address_line1,o.delivery_address_line2,
          o.delivery_postal_code,o.delivery_latitude,o.delivery_longitude,
          s.provider_service_code,s.provider_province_code,s.provider_city_code,
          s.provider_order_type,s.provider_box_id,s.provider_package_weight_g,
          s.provider_register_type,s.provider_content_type,s.provider_pay_type,
          s.provider_employee_code,s.provider_kiosk_id,s.provider_metadata,s.registration_attempts
        from shipment s
        join commerce_order o on o.id=s.order_id
        where s.provider_code='tapin'
          and s.provider_order_id is null
          and o.payment_status='paid'
          and s.registration_state='pending'
          and (s.registration_next_attempt_at is null or s.registration_next_attempt_at<=now())
        order by o.created_at,s.id
        for update of s skip locked
        limit 1
      `.execute(tx)
    ).rows[0];
    if (!row) return null;

    const lineRows = (
      await sql<{
        title: string;
        quantity: number;
        unit_price_irr: string;
        shipping_weight_g: number | null;
      }>`
        select title,quantity,unit_price_irr::text,shipping_weight_g
        from commerce_order_line
        where order_id=${row.order_id}
        order by position,id
      `.execute(tx)
    ).rows;
    if (
      !lineRows.length ||
      lineRows.some((line) => line.shipping_weight_g === null || line.shipping_weight_g <= 0)
    ) {
      await sql`
        update shipment
        set registration_state='failed',registration_error_code='ShippingProductWeightMissing',
            registration_lease_until=null,updated_at=now()
        where id=${row.shipment_id}
      `.execute(tx);
      await createNotification(tx, {
        dedupeKey: 'tapin-registration-weight:' + row.shipment_id,
        severity: 'error',
        title: 'ثبت مرسوله Tapin متوقف شد',
        body: 'وزن یکی از اقلام سفارش برای ثبت مرسوله معتبر نیست.',
        audienceCapability: 'order.transition',
        resourceType: 'Order',
        resourceId: row.order_id,
      });
      return 'skipped';
    }

    await sql`
      update shipment
      set registration_state='registering',
          registration_attempts=registration_attempts+1,
          registration_error_code=null,
          registration_lease_until=now()+interval '2 minutes',
          updated_at=now()
      where id=${row.shipment_id}
    `.execute(tx);

    return {
      ...row,
      registration_attempts: row.registration_attempts + 1,
      products: lineRows.map((line) => ({
        count: line.quantity,
        discountIrr: '0',
        priceIrr: line.unit_price_irr,
        title: line.title,
        weightG: line.shipping_weight_g!,
      })),
    };
  });
}

/** Validates the job locally; throwing here means nothing has been sent to the carrier. */
function registrationRequest(
  job: RegistrationJob,
  tapin: TapinClient,
): () => Promise<TapinRegistration> {
  if (!job.customer_name || !job.customer_phone) throw new TapinError('InvalidResponse');
  const receiver = tapinReceiver({
    name: job.customer_name,
    mobile: job.customer_phone,
    email: job.customer_email,
    province: job.delivery_province,
    city: job.delivery_city,
    addressLine1: job.delivery_address_line1,
    addressLine2: job.delivery_address_line2,
    postalCode: job.delivery_postal_code,
  });
  if (job.provider_service_code === 'tipax') {
    if (job.delivery_latitude === null || job.delivery_longitude === null)
      throw new TapinError('InvalidResponse');
    const request = {
      manualId: job.order_number,
      receiver,
      latitude: job.delivery_latitude,
      longitude: job.delivery_longitude,
      method: tipaxMethodConfig(job.provider_metadata),
      products: job.products,
      provinceCode: job.provider_province_code,
      cityCode: job.provider_city_code,
    };
    return () => tapin.registerTipaxOrder(request);
  }
  const request = {
    manualId: job.order_number,
    receiver,
    method: postMethodConfig(job),
    products: job.products,
    provinceCode: job.provider_province_code,
    cityCode: job.provider_city_code,
  };
  return () => tapin.registerOrder(request);
}

async function markRegistrationFailure(
  db: Database,
  job: RegistrationJob,
  error: unknown,
  sent = true,
): Promise<void> {
  // A failed fetch, invalid response or database write can follow a successful
  // carrier registration. Retrying without reconciliation can bill twice.
  const rejected = sent && error instanceof TapinError && error.code === 'Rejected';
  const code = !sent
    ? 'TapinRegistrationDataInvalid'
    : rejected
      ? 'TapinRejected' + (error.providerStatus ? ':' + error.providerStatus : '')
      : 'TapinRegistrationOutcomeUnknown';
  await writeTransaction(db, async (tx) => {
    await sql`
      update shipment
      set registration_state='failed',
          registration_error_code=${code},
          registration_next_attempt_at=null,
          registration_lease_until=null,
          updated_at=now()
      where id=${job.shipment_id} and registration_state='registering'
    `.execute(tx);
    await createNotification(tx, {
      dedupeKey: 'tapin-registration-attention:' + job.shipment_id + ':' + code,
      severity: 'error',
      title: !sent
        ? 'اطلاعات ثبت مرسوله ناقص است'
        : rejected
          ? 'ثبت مرسوله رد شد'
          : 'نتیجه ثبت مرسوله نامشخص است',
      body: !sent
        ? 'اطلاعات گیرنده یا روش ارسال معتبر نیست و چیزی به Tapin/Tipax ارسال نشد؛ پس از اصلاح اطلاعات دوباره ثبت کنید.'
        : rejected
          ? 'Tapin اطلاعات مرسوله را نپذیرفت؛ اصلاح اطلاعات لازم است.'
          : 'قبل از هر ثبت مجدد، وجود مرسوله را در Tapin/Tipax بررسی کنید.',
      audienceCapability: 'order.transition',
      resourceType: 'Order',
      resourceId: job.order_id,
    });
  });
}

export async function processTapinRegistrations(
  db: Database,
  tapin: TapinClient,
  maxJobs = 10,
): Promise<number> {
  await quarantineExpiredRegistrations(db);
  let completed = 0;
  for (let index = 0; index < maxJobs; index += 1) {
    const job = await claimRegistration(db);
    if (!job) break;
    if (job === 'skipped') continue;
    let send: () => Promise<TapinRegistration>;
    try {
      send = registrationRequest(job, tapin);
    } catch (error) {
      await markRegistrationFailure(db, job, error, false);
      continue;
    }
    try {
      const registered = await send();
      await writeTransaction(db, async (tx) => {
        const current = (
          await sql<{ status: ShipmentStatus }>`
            select status from shipment where id=${job.shipment_id} for update
          `.execute(tx)
        ).rows[0];
        if (!current) return;
        const nextStatus =
          job.provider_service_code === 'tipax'
            ? mapTipaxStatus(registered.status, current.status)
            : mapPostStatus(registered.status, current.status);
        await sql`
          update shipment
          set provider_order_id=${registered.orderId},
              provider_status_code=${registered.status},
              provider_status_changed_at=now(),
              tracking_code=${registered.barcode || null},
              carrier_reference=${registered.orderId},
              registration_state='registered',
              registration_error_code=null,
              registration_next_attempt_at=null,
              registration_lease_until=null,
              registered_at=coalesce(registered_at,now()),
              status=${nextStatus},
              shipped_at=case when ${nextStatus}='shipped' then coalesce(shipped_at,now()) else shipped_at end,
              delivered_at=case when ${nextStatus}='delivered' then coalesce(delivered_at,now()) else delivered_at end,
              version=version+1,updated_at=now()
          where id=${job.shipment_id}
        `.execute(tx);
        await sql`
          insert into shipment_provider_event(
            id,shipment_id,provider_code,provider_status_code,event_type
          ) values(
            ${randomUUID()},${job.shipment_id},'tapin',${registered.status},'registered'
          )
        `.execute(tx);
        if (nextStatus !== current.status) {
          const eventId = randomUUID();
          await sql`
            insert into shipment_event(id,shipment_id,from_status,to_status,reason)
            values(
              ${eventId},${job.shipment_id},${current.status},${nextStatus},'Tapin status sync'
            )
          `.execute(tx);
          if (nextStatus === 'shipped' || nextStatus === 'delivered')
            await enqueueSms(
              tx,
              nextStatus === 'shipped' ? 'shipping_dispatched' : 'order_delivered',
              'shipment',
              eventId,
            );
        }
        await sql`
          update commerce_order
          set fulfillment_status=${fulfillmentFor(nextStatus)},updated_at=now()
          where id=${job.order_id}
        `.execute(tx);
      });
      completed += 1;
    } catch (error) {
      await markRegistrationFailure(db, job, error);
    }
  }
  return completed;
}

type SyncRow = {
  shipment_id: string;
  order_id: string;
  order_number: string;
  provider_service_code: 'post' | 'tipax';
  provider_order_id: string;
  provider_status_code: number | null;
  tracking_code: string | null;
  status: ShipmentStatus;
};

async function syncCandidates(db: Database): Promise<SyncRow[]> {
  return readTransaction(
    db,
    async (tx) =>
      (
        await sql<SyncRow>`
        select
          s.id shipment_id,s.order_id,o.order_number,s.provider_service_code,
          s.provider_order_id,s.provider_status_code,s.tracking_code,s.status
        from shipment s
        join commerce_order o on o.id=s.order_id
        where s.provider_code='tapin'
          and s.provider_order_id is not null
          and s.registration_state='registered'
          and s.status not in ('delivered','cancelled')
        order by s.updated_at,s.id
        limit 100
      `.execute(tx)
      ).rows,
  );
}

async function applyStatus(
  tx: TransactionContext,
  row: SyncRow,
  provider: { orderId: string; barcode: string | null; status: number },
): Promise<boolean> {
  const locked = (
    await sql<{
      status: ShipmentStatus;
      provider_status_code: number | null;
      tracking_code: string | null;
    }>`
      select status,provider_status_code,tracking_code
      from shipment where id=${row.shipment_id} for update
    `.execute(tx)
  ).rows[0];
  if (!locked) return false;
  if (
    locked.provider_status_code === provider.status &&
    (!provider.barcode || locked.tracking_code === provider.barcode)
  )
    return false;

  const nextStatus =
    row.provider_service_code === 'tipax'
      ? mapTipaxStatus(provider.status, locked.status)
      : mapPostStatus(provider.status, locked.status);
  await sql`
    update shipment
    set provider_status_code=${provider.status},
        provider_status_changed_at=now(),
        tracking_code=coalesce(${provider.barcode},tracking_code),
        status=${nextStatus},
        shipped_at=case when ${nextStatus}='shipped' then coalesce(shipped_at,now()) else shipped_at end,
        delivered_at=case when ${nextStatus}='delivered' then coalesce(delivered_at,now()) else delivered_at end,
        version=version+1,updated_at=now()
    where id=${row.shipment_id}
  `.execute(tx);
  await sql`
    insert into shipment_provider_event(
      id,shipment_id,provider_code,provider_status_code,event_type
    ) values(
      ${randomUUID()},${row.shipment_id},'tapin',${provider.status},'status.changed'
    )
  `.execute(tx);
  if (nextStatus !== locked.status) {
    const eventId = randomUUID();
    await sql`
      insert into shipment_event(id,shipment_id,from_status,to_status,reason)
      values(
        ${eventId},${row.shipment_id},${locked.status},${nextStatus},'Tapin status sync'
      )
    `.execute(tx);
    if (nextStatus === 'shipped' || nextStatus === 'delivered')
      await enqueueSms(
        tx,
        nextStatus === 'shipped' ? 'shipping_dispatched' : 'order_delivered',
        'shipment',
        eventId,
      );
  }
  await sql`
    update commerce_order
    set fulfillment_status=${fulfillmentFor(nextStatus)},updated_at=now()
    where id=${row.order_id}
  `.execute(tx);
  return true;
}

export async function processTapinStatusSync(db: Database, tapin: TapinClient): Promise<number> {
  const candidates = await syncCandidates(db);
  if (!candidates.length) return 0;

  const postCandidates = candidates.filter((item) => item.provider_service_code === 'post');
  const tipaxCandidates = candidates.filter((item) => item.provider_service_code === 'tipax');

  const postStatuses = postCandidates.length
    ? await tapin.bulkStatus(postCandidates.map((item) => item.provider_order_id))
    : [];
  const postByOrder = new Map(postStatuses.map((item) => [item.orderId, item]));

  const tipaxStatuses = tipaxCandidates.length
    ? await tapin.bulkTipaxStatus(
        tipaxCandidates.map((item) => ({
          manualId: item.order_number,
          barcode: item.tracking_code,
        })),
      )
    : [];
  const tipaxByManual = new Map(tipaxStatuses.map((item) => [item.manualId, item]));

  let changed = 0;
  for (const candidate of candidates) {
    const provider =
      candidate.provider_service_code === 'tipax'
        ? tipaxByManual.get(candidate.order_number)
        : postByOrder.get(candidate.provider_order_id);
    if (!provider) continue;
    const applied = await writeTransaction(db, (tx) => applyStatus(tx, candidate, provider));
    if (applied) changed += 1;
  }
  return changed;
}
