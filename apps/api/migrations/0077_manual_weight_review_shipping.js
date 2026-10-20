import { sql } from 'kysely';

export async function up(db) {
  // Static checkout fallback for legacy items with no verified gross shipping weight.
  // Zero in the order is NOT a free-shipping claim; the separately charged amount
  // must be agreed with the customer before dispatch. Never register with Tapin.
  await sql
    .raw(
      `
    insert into shipping_method(
      id,code,name,description,status,tracking_enabled,
      eta_min_days,eta_max_days,sort_order,pricing_mode
    ) values (
      gen_random_uuid(),'manual_weight_review','هماهنگی دستی ارسال',
      'وزن و هزینه ارسال پس از ثبت سفارش توسط پشتیبانی بررسی و هزینه آن جداگانه اعلام می‌شود؛ هزینه ارسال در مبلغ فعلی سفارش نیست.',
      'active',false,1,30,9500,'static'
    )
    on conflict (code) do nothing;
    insert into shipping_rate(id,zone_id,method_id,amount_irr,status)
    select gen_random_uuid(),z.id,m.id,0,'active'
    from shipping_zone z
    cross join shipping_method m
    where z.status='active' and m.code='manual_weight_review'
    on conflict (zone_id,method_id) do nothing;
  `,
    )
    .execute(db);
}
export async function down(db) {
  // Existing order snapshots remain immutable. Rollback only removes fallback
  // eligibility, not previously accepted/manual orders.
  await sql
    .raw(
      `
    update shipping_rate set status='inactive'
    where method_id=(select id from shipping_method where code='manual_weight_review');
    update shipping_method set status='inactive' where code='manual_weight_review';
  `,
    )
    .execute(db);
}
