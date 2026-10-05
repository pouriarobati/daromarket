# SF-BL-046 — Order Tracking UX V2

Status: Implemented.

## Goal

Customer Account now presents Order and Shipment progress as a deterministic customer-facing timeline instead of exposing a flat pair of internal status values.

## Authoritative data model

The account order projection remains customer-scoped and now joins the Order-owned shipping snapshot with the current Shipment record.

Each account order exposes:

- Order status and Payment status;
- immutable Order-time shipping method name;
- immutable Order-time `shippingEtaMinDays` / `shippingEtaMaxDays`;
- current Shipment status;
- tracking code when present;
- actual shipped and delivered timestamps when present.

No current Shipping-rule lookup is used to rewrite historical ETA. The displayed range is explicitly described as the range recorded when the order was created.

## Timeline mapping

The UI maps authoritative states to five customer-facing stages:

1. ثبت سفارش
2. تأیید سفارش
3. آماده‌سازی
4. ارسال
5. تحویل

Order and Shipment state are combined only for monotonic presentation. Shipment `ready`, `shipped` and `delivered` can advance the corresponding timeline stage when they provide stronger fulfillment evidence.

Cancelled Orders/Shipments stop future progress rather than showing unobserved stages as completed. A failed Shipment is surfaced as requiring follow-up and does not imply delivery progress.

No raw internal status code or internal Order/Shipment identifier is displayed.

## UX

Order cards now include:

- order number and date;
- current customer-facing fulfillment status;
- localized Payment status;
- total;
- responsive desktop/mobile timeline;
- shipping method when available;
- Order-time ETA range when available;
- tracking code when available;
- actual shipped/delivered timestamps;
- explicit empty state;
- a `به‌روزرسانی وضعیت` recovery action that reloads authoritative account/order data.

The timeline is horizontal on wider layouts and collapses to a vertical RTL-safe sequence on mobile.

## Validation

Validated with the repository-pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- contract generation/check: PASS;
- API typecheck: PASS;
- Storefront typecheck: PASS;
- Storefront tests: 81/81 PASS;
- deterministic timeline progression tests: PASS;
- cancelled/failed non-fabrication tests: PASS;
- immutable ETA snapshot formatting tests: PASS.

Expected-delivery dates are not fabricated from calendar arithmetic. Only configured ETA-day snapshots and actual Shipment timestamps are displayed.
