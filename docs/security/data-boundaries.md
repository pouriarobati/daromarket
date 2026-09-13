# Field access, privacy and redaction

| Data | Public/customer access | Staff/internal access | Logs/events/audit policy |
| --- | --- | --- | --- |
| Product/category/brand/content | published read views only; readiness/draft internals excluded | relevant catalog/content capability | event IDs/revisions only; audit redacted field change summaries |
| Price/inventory | approved public offer and availability view; no supplier/source/cost/account quantities unless approved | pricing/inventory capabilities | no full source credentials; balances in protected movement history |
| Customer profile/address | owner only | customer.read redacted; customer.pii.read + purpose for additional fields | no raw name/contact/address in logs/Outbox/Audit diffs |
| Order snapshots | owner or separately approved guest proof; no ID-only tracking | order.read operational fields; additional contact fields require justified field permission | order ID/state/correlation safe; raw delivery data excluded |
| Payment | owner sees sanitized status/redirect, no merchant secrets | payment.read/reconcile; verified evidence port restricted | no PAN/card/CVV/token/OTP/raw callback or provider credentials |
| Credentials/sessions/challenges | secure transport only; never response verifier/hash | Identity adapter only; staff cannot read secrets | all secret fields redacted; challenge delivery encrypted transiently |
| Staff roles | no public/customer access | staff/role capabilities, grantable scope | capability changes audited; no credentials |
| Media | ready immutable derivatives and contextual alt | media permissions and owner resource capability | signed URLs/source keys not logged; safe digest/asset IDs internally |
| Audit/outbox/dead letters | no public/customer access | audit.read or operations.jobs.read with field filtering | payloads remain redacted even in operational consoles |

Encrypt restricted contact/delivery-secret material with managed keys/configuration appropriate to the approved deployment; searchable contact equality uses a keyed normalized lookup hash with versioned normalization, never a plain unsalted low-entropy hash. Key storage/rotation/geography and retention are Q-INF-01 operational gates; no keys are generated here. Minimize copied personal data; order snapshots retain only approved fulfillment fields. Encryption does not replace resource authorization.

Request/correlation IDs are generated/validated server-side UUIDs; a supplied ID has a strict format/length and cannot become arbitrary log text. Structured logs contain operation, route template, status, latency, safe failure code and correlation; omit request/response bodies by default. Database errors map to public error codes, not SQL/schema/stack leakage. Do not place PII in metric labels. Search inputs and customer lookup strings are not logged raw. Audit logs record sensitive read purpose and field names, not the viewed values.

Retention/legal holds and erasure are owner-approved workflows (Q-INF-01/Q-CUS-02), not generic DELETE endpoints. History/Outbox receipts remain while reconciliation/replay is possible. Export/import/bulk operations require separate scope/approval and contracts before adding endpoints. [Permissions](admin-permissions.md), [Audit](../domain/audit.md), [API errors](../api/errors.md).
