import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE cart (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','converted','expired')),
  anonymous_token_hash bytea UNIQUE,
  customer_id uuid REFERENCES customer_profile(principal_id),
  converted_order_id uuid UNIQUE REFERENCES commerce_order,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(num_nonnulls(anonymous_token_hash,customer_id)=1),
  CHECK((state='converted')=(converted_order_id IS NOT NULL))
);
CREATE INDEX cart_customer_active ON cart(customer_id,updated_at DESC)
  WHERE customer_id IS NOT NULL AND state='active';

CREATE TABLE cart_item (
  id uuid PRIMARY KEY,
  cart_id uuid NOT NULL REFERENCES cart ON DELETE CASCADE,
  sku_id uuid NOT NULL REFERENCES sku,
  quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 999),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(cart_id,sku_id), UNIQUE(id,cart_id)
);
`,
    )
    .execute(db);
  await phaseTwo(db);
  await phaseThree(db);
  await harden(db);
}
async function phaseTwo(db) {
  await sql
    .raw(
      `
CREATE TABLE checkout_attempt (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  cart_id uuid NOT NULL REFERENCES cart,
  cart_version bigint NOT NULL CHECK(cart_version>0),
  state text NOT NULL DEFAULT 'open'
    CHECK(state IN ('open','order_created','abandoned')),
  customer_id uuid REFERENCES customer_profile(principal_id),
  guest_name text,
  guest_phone text,
  guest_email text,
  province text NOT NULL,
  city text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  postal_code text,
  quote_id uuid UNIQUE,
  order_id uuid UNIQUE REFERENCES commerce_order,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK((customer_id IS NULL)=(guest_phone IS NOT NULL)),
  CHECK(state<>'order_created' OR order_id IS NOT NULL)
);
CREATE UNIQUE INDEX checkout_open_cart ON checkout_attempt(cart_id)
  WHERE state='open';
`,
    )
    .execute(db);
}

async function phaseThree(db) {
  await sql
    .raw(
      `
CREATE TABLE checkout_quote (
  id uuid PRIMARY KEY,
  attempt_id uuid NOT NULL REFERENCES checkout_attempt,
  cart_id uuid NOT NULL REFERENCES cart,
  cart_version bigint NOT NULL CHECK(cart_version>0),
  status text NOT NULL CHECK(status IN ('delivery_unresolved','ready','expired')),
  subtotal_irr numeric(38,0) NOT NULL CHECK(subtotal_irr>=0),
  discount_irr numeric(38,0) NOT NULL DEFAULT 0 CHECK(discount_irr>=0),
  shipping_irr numeric(38,0) CHECK(shipping_irr>=0),
  tax_irr numeric(38,0) CHECK(tax_irr>=0),
  total_irr numeric(38,0) CHECK(total_irr>=0),
  quote_fingerprint text NOT NULL,
  address_fingerprint text NOT NULL,
  policy_version text NOT NULL CHECK(policy_version='checkout-quote-v1'),
  evaluated_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK(expires_at>evaluated_at),
  CHECK(
    (status='ready' AND shipping_irr IS NOT NULL AND tax_irr IS NOT NULL AND total_irr IS NOT NULL)
    OR (status<>'ready' AND total_irr IS NULL)
  )
);
CREATE INDEX checkout_quote_attempt ON checkout_quote(attempt_id,evaluated_at DESC,id DESC);
CREATE TABLE checkout_quote_line (
  id uuid PRIMARY KEY,
  quote_id uuid NOT NULL REFERENCES checkout_quote ON DELETE CASCADE,
  position integer NOT NULL CHECK(position>=0),
  cart_item_id uuid NOT NULL,
  sku_id uuid NOT NULL REFERENCES sku,
  product_id uuid NOT NULL REFERENCES product,
  title text NOT NULL,
  sku_code text NOT NULL,
  quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 999),
  unit_selling_irr numeric(38,0) NOT NULL CHECK(unit_selling_irr>0),
  line_subtotal_irr numeric(38,0) NOT NULL CHECK(line_subtotal_irr>=0),
  price_timeline_id uuid REFERENCES price_timeline,
  price_timeline_version bigint,
  inventory_available bigint NOT NULL CHECK(inventory_available>=0),
  issue text,
  UNIQUE(quote_id,position), UNIQUE(quote_id,cart_item_id)
);
ALTER TABLE checkout_attempt
  ADD FOREIGN KEY(quote_id) REFERENCES checkout_quote(id)
  DEFERRABLE INITIALLY DEFERRED;
`,
    )
    .execute(db);
}
async function harden(db) {
  const current = await sql`select current_user as name`.execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql
    .raw(`REVOKE UPDATE, DELETE, TRUNCATE ON checkout_quote, checkout_quote_line FROM ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS checkout_quote_line;
ALTER TABLE checkout_attempt DROP CONSTRAINT IF EXISTS checkout_attempt_quote_id_fkey;
DROP TABLE IF EXISTS checkout_quote;
DROP TABLE IF EXISTS checkout_attempt;
DROP TABLE IF EXISTS cart_item;
DROP TABLE IF EXISTS cart;
`,
    )
    .execute(db);
}
