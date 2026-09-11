# Observable third-party services and current software markers

Scope: public HTML and anonymous checkout source; no browser network trace, private configuration, backend access, provider login or payment initiation. “Observed” below means referenced by source, not necessarily loaded or active at runtime. No future platform is selected.

| Finding | Evidence | Classification | What can/cannot be concluded |
| --- | --- | --- | --- |
| eNAMAD trust seal | Homepage link to `trustseal.enamad.ir`; source marker in E004/E074 | Observed | Public trust-link integration; seal validity was not independently checked and its code is not a backend credential. |
| Google reCAPTCHA | Google fallback/API resource and recaptcha marker in [E030](../../references/current-site/captures/E030.json) and other form sources | Observed | Form-side integration reference; challenge, version, activation, and verification behavior untested. |
| Google Fonts | `fonts.googleapis.com` resource hint/reference in shared HTML | Observed | External font dependency candidate; actual font downloads and local fallback unverified. |
| unpkg | `https://unpkg.com` source resource reference | Observed | External resource hint; no specific package/provider role established from this alone. |
| Gravatar | `secure.gravatar.com` avatar URL in structured author metadata | Observed | Public avatar reference; not evidence of an identity provider or customer authentication service. |
| WordPress/WooCommerce-style current output | `wp-content`, commerce classes/forms, and robots exclusions naming commerce upload/log directories | Observed markers; Inferred current plugin-based composition | Records existing output only. Does not authorize these products as the rebuild core or establish private versions/data model. |
| Digits | `wp-content/plugins/digits` paths and `dig_*` fields | Observed | Auth UI integration marker; SMS provider, success, and costs unknown. |
| Elementor | Generator meta identifies Elementor in captured source | Observed declared marker | Public presentation generator declaration, not verified private installed configuration. |
| Analytics/tag manager/chat/monitoring/marketing pixels | No positive identification in sampled source marker checks | Unknown | Absence from this extraction is not proof of absence; delayed/consent-based loading was not observable. |
| Zibal payment label | [C007 checkout source](../../references/current-site/cart-session/C007.json) displays Zibal and a payment-method radio control | Observed | Configured public payment option; no gateway request, contract, settlement or successful payment verified. Not a future provider selection. |
| Maps/CDN/image storage | First-host image paths and public resource references | Unknown | Cannot infer physical storage host, CDN architecture or map service from these alone. |

All primary references are in the `resources`, `inline_integration_markers`, `meta`, or `structured_data` fields of [captures](../../references/current-site/README.md). A `gmpg.org/xfn/11` profile reference is metadata, not evidence of a commerce integration. Future integration scope requires contracts/owner confirmation, particularly Q-PAY-01 and Q-INF-02.
