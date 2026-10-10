import { sql } from 'kysely';

export async function up(db) {
  await sql`
    create table commerce_checkout_policy (
      id smallint primary key default 1 check(id=1),
      minimum_order_subtotal_irr numeric(20,0) not null default 0
        check(minimum_order_subtotal_irr >= 0 and mod(minimum_order_subtotal_irr,10)=0),
      version bigint not null default 1 check(version>=1),
      updated_at timestamptz not null default now()
    )
  `.execute(db);
  await sql`insert into commerce_checkout_policy(id) values(1)`.execute(db);
}

export async function down(db) {
  await sql`drop table commerce_checkout_policy`.execute(db);
}
