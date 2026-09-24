# Phase 24 — Price History & Scheduled Pricing

Status: implemented.

- Dedicated Admin workspace at `/pricing`.
- Central view of up to 1,000 SKU price timelines with current price, upcoming price, activation time, and revision count.
- Existing immutable price revisions remain the history source of truth.
- A scheduled change creates one new selected revision with contiguous current and future price periods.
- Price activation is evaluated from PostgreSQL time through `price_period.valid_from/valid_to`; no application cron is required for correctness.
- Existing optimistic concurrency, exact IRR persistence, Toman input boundary, audit, and outbox events are preserved.
- Timeline writes now support bounded non-overlapping temporal periods while requiring a currently effective period.
