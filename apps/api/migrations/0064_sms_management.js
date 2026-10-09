import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE sms_template (
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  event_key text PRIMARY KEY CHECK(event_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  title text NOT NULL CHECK(length(title) BETWEEN 2 AND 120),
  channel text NOT NULL CHECK(channel IN ('otp','transactional')),
  variables jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(variables)='array'),
  draft_body text NOT NULL DEFAULT '' CHECK(length(draft_body)<=1800),
  draft_provider_template text,
  published_body text,
  published_provider_template text,
  enabled boolean NOT NULL DEFAULT false,
  -- Approval is provider-reported only. Local edits never change it to approved.
  published_approved boolean NOT NULL DEFAULT false,
  provider_approval text NOT NULL DEFAULT 'unverified'
    CHECK(provider_approval IN ('unverified','PendingReview','Approved','Rejected')),
  version integer NOT NULL DEFAULT 1 CHECK(version>=1),
  published_version integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CHECK(published_version IS NULL OR published_version<=version),
  CHECK(draft_provider_template IS NULL OR draft_provider_template ~ '^[A-Za-z][A-Za-z0-9-]{0,63}$'),
  CHECK(published_provider_template IS NULL OR published_provider_template ~ '^[A-Za-z][A-Za-z0-9-]{0,63}$')
);
CREATE TABLE sms_template_revision (
  id uuid PRIMARY KEY,
  event_key text NOT NULL REFERENCES sms_template(event_key),
  version integer NOT NULL,
  action text NOT NULL CHECK(action IN ('save','publish','toggle','submit','sync')),
  body text NOT NULL,
  provider_template text,
  actor_id uuid,
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 3 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_key,version)
);
CREATE INDEX sms_template_revision_timeline ON sms_template_revision(event_key,version DESC);
CREATE TABLE sms_delivery_log (
  id uuid PRIMARY KEY,
  event_key text NOT NULL REFERENCES sms_template(event_key),
  template_version integer,
  dedupe_key text NOT NULL UNIQUE,
  recipient_hint text NOT NULL CHECK(length(recipient_hint)<=16),
  state text NOT NULL CHECK(state IN ('pending','accepted','failed','unknown','delivered')),
  provider_message_id text,
  failure_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_delivery_log_created_at ON sms_delivery_log(created_at DESC,id DESC);
INSERT INTO sms_template(event_key,title,channel,variables,draft_body,draft_provider_template) VALUES
('customer_login','کد ورود و ثبت نام','otp','["otp"]'::jsonb,'کد ورود دارومارکت: {otp}',null),
('order_created','ثبت سفارش','transactional','["order_number"]'::jsonb,'سفارش {order_number} با موفقیت ثبت شد.',null),
('payment_confirmed','تأیید پرداخت','transactional','["order_number"]'::jsonb,'پرداخت سفارش {order_number} تأیید شد.',null),
('shipping_dispatched','ارسال سفارش','transactional','["order_number","shipping_provider","tracking_code"]'::jsonb,'سفارش {order_number} با {shipping_provider} ارسال شد. کد رهگیری: {tracking_code}',null),
('order_delivered','تحویل سفارش','transactional','["order_number"]'::jsonb,'سفارش {order_number} تحویل داده شد.',null),
('back_in_stock','موجود شدن محصول','transactional','["product_name"]'::jsonb,'محصول {product_name} دوباره موجود شد.',null);
`,
    )
    .execute(db);
}
export async function down(db) {
  await sql
    .raw(
      'DROP TABLE IF EXISTS sms_delivery_log; DROP TABLE IF EXISTS sms_template_revision; DROP TABLE IF EXISTS sms_template;',
    )
    .execute(db);
}
