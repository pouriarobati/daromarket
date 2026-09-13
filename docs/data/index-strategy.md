# Query-driven index strategy

Decision: start with PK/unique indexes and these concrete access paths; do not duplicate their underlying btrees. Every FK used for reference impact or joins gets a supporting index unless its leading columns already match one. Validate with representative approved data and EXPLAIN ANALYZE in an authorized phase; no invented cardinality, benchmark or production SLA is claimed. PostgreSQL statistics/partial predicates and write cost must be reviewed before extra indexes.

| Query / table | Proposed index | Why / limits |
| --- | --- | --- |
| Route resolve | route_claim unique(namespace_id,normalized_path) | one canonical claim, redirects included |
| Product public/administrative list | product(status,updated_at DESC,id DESC); product(brand_id,id) | deterministic cursor and brand impact; public price sort is authoritative join, not this index |
| Product title operator search | pg_trgm GIN over approved normalized search projection | avoid ILIKE full catalog scans; raw code lookup separate |
| SKU list/detail/code | sku(product_id,status,id); unique(product_id,option_signature); unique code COLLATE C | global exact stable code lookup; barcode scanning/import index deferred until needed |
| Category children/ancestors | category(parent_id,position) unique; parent FK | adjacency recursive ancestors; structure guard prevents invalid moves |
| Products by category | product_category(category_id,product_id) plus PK reverse | membership and impact; primary membership FK covered by PK |
| Brand archive/impact | brand(status,name,id); product(brand_id,id) | browse and active references without reverse repository writes |
| Facets / typed values | product_attribute(definition_id,value_id,product_id) WHERE value_id IS NOT NULL; numeric analog(definition_id,number_value,product_id) | only approved filterable definitions justify numeric/text indexes; SKU equivalent when queried |
| Current price | price_timeline unique(sku_id); price_period(revision_id,valid_from DESC) | canonical IRR only; selected revision and interval; no stale current-price field |
| Price history | price_revision(timeline_id,revision_number DESC) | stable cursor/read-only revisions |
| Inventory account lookup | unique inventory_account(sku_id,stock_location_id); unique(id,sku_id); inventory_account(stock_location_id,sku_id) | fixed location-aware grain; reverse location impact, no multi-warehouse allocation |
| Active location | unique stock_location(code); unique(status) WHERE status='active' | at most one active; controlled provisioning enforces exactly one before inventory commands |
| Eligibility history | product_sale_eligibility_history(product_id,product_version) unique | ordered attributed decisions; latest status on Product, history append-only |
| Tax classification | tax_classification(code) unique; sku(tax_classification_id,id) | classification reference/impact only; no rate/exemption invented |
| Staff MFA / delegation | unique active identity_mfa_factor(principal_id) WHERE revoked_at IS NULL; identity_challenge(preauth_id,expires_at); admin_grant_scope(permission_id,admin_user_id) | replay/expiry and role-grant impact; no index on secret material |
| Reservation expiry | inventory_reservation(expires_at,id) WHERE state='held' | bounded due work, state/expiry checked again under locks |
| Stock movement history | inventory_movement(account_id,recorded_at DESC,id DESC); reservation_line FK | cursor plus reservation audit/reconciliation |
| Owner cart | cart(customer_id,updated_at DESC,id DESC) WHERE state='active'; unique anonymous hash | not unique active customer until cart count policy answered |
| Cart items / checkout outcome | unique cart_item(cart_id,sku_id); checkout_attempt(cart_id,created_at DESC,id DESC); unique order checkout ID | bounded intent and permanent duplicate prevention |
| Customer orders | commerce_order(customer_id,placed_at DESC,id DESC) | ownership filter before pagination; public number exact lookup unique |
| Admin order queue | commerce_order(commercial_state,placed_at DESC,id DESC); optional payment_condition partial exception index | specific operational queues, no index for every arbitrary combined filter |
| Customer support search | identity_identifier unique(realm,kind,normalized_lookup_hash); customer(principal_id) unique | authorized exact verified-contact lookup; no broad plaintext PII index |
| Payment reconciliation | payment_attempt(payment_id,created_at DESC,id DESC); payment_reconciliation_case(state,updated_at,id) | bounded current attempts and unresolved cases |
| Provider callback matching | unique reference scope/kind/value; callback receipt unique key hash | race-safe dedup and lookup without raw callback payload |
| Staff sessions / assignments | unique session token hash; identity_session(principal_id,revoked_at); reverse role_permission(permission_id,role_id); admin_user_role(role_id,admin_user_id) | revocation and role impact; no cookie-only authorization cache |
| Media usage / cleanup | product_media(media_asset_id,product_id); sku_media(media_asset_id,sku_id); content_media(asset_id,revision_id); media_retention_hold(asset_id); media_cleanup_intent(state,next_attempt_at,id) | same reference guard; due cleanup query never scans storage keys from user input |
| Content history/publish | content_item(status,updated_at DESC,id DESC); content_revision(content_id,revision_number DESC) | current/historical read paths |
| Redirect impact/history | route_claim(target_route_id) WHERE target_route_id IS NOT NULL; route_history(route_id,recorded_at DESC,id DESC) | update aliases and detect chain/cycle under namespace lock |
| Outbox relay | outbox_delivery(next_attempt_at,id) WHERE state IN ('pending','leased','enqueued'); outbox_delivery(state,updated_at,id) | find due/unacknowledged work and lease recovery; exact predicate finalized with query plan |
| Consumer dedup / replay | unique receipt(event_id,consumer_code,effect_key); outbox_event(aggregate_type,aggregate_id,aggregate_version) | event order is aggregate version, not timestamp or UUID order |
| Audit resource/history | audit_log(resource_type,resource_id,recorded_at DESC,id DESC); audit_log(actor_principal_id,recorded_at DESC,id DESC); audit_log(request_id) | authorized investigation; no GIN on full sensitive diff |
| Idempotency expiry | unique scope/key hash; idempotency_record(expires_at,id) WHERE state='completed' | clean terminal records only; never expire in-flight unresolved work |
| Search candidates | search_document PK; GIN(document_vector); GIN(title_normalized gin_trgm_ops); search_dirty_key PK | PostgreSQL search baseline, generation/visibility filter applied; candidate ranking is derived |

No partitioning/sharding/read replica is selected without volume/retention evidence (Q-INF-01). Later broad export jobs need bounded keyset batches. Exact counts for commerce filters come from the same authoritative snapshot, not estimates from these indexes.
