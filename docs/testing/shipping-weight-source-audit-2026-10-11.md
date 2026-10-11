# Shipping weight source audit — 2026-10-11

## Observed local state

The local catalog currently has **1,757 SKU records** and **1,757 missing positive verified gross shipping weights**. All verified-weight imports must use `apps/api/scripts/import-verified-shipping-weights.mjs`, with source evidence and title/SKU matching, and must be backed by measured **packed SKU weight** (not the numerical contents on the retail label). The existing legacy public catalog snapshot has no reliable packed-weight field.

## Directly researched exact product cases

| Exact local product / SKU | Public retailer observations | Decision |
| --- | --- | --- |
| کپسول گرناهیر پریمیوم آدریان ۳۰ عدد / `edf0f232-85de-478f-9802-13250a952706` | 40 g at [Mer30Daru](https://mer30daru.com/product/108202/adrian-gernahair-premium-30-oral-capsules/); 36 g at [Ebneyamin](https://ebneyamin.ir/Store/%DA%A9%D9%BE%D8%B3%D9%88%D9%84-%DA%AF%D8%B1%D9%86%D8%A7%D9%87%DB%8C%D8%B1-%D9%BE%D8%B1%DB%8C%D9%85%DB%8C%D9%88%D9%85-%D8%A2%D8%AF%D8%B1%DB%8C%D8%A7%D9%86-30-%D8%B9%D8%AF%D8%AF%DB%8C/); 35 g at [Hivaj](https://hivaj.com/product/adrian-granahair-premium-capsules/). | **Blocked:** conflicting values, and no explicit gross-packed-weight description. |
| کپسول شیتاکه پلانتا ۶۰ عدد / `50e8150f-4023-42c0-ba22-32d61e9b4019` | 58 g at [Daroomar](https://daroomar.com/shop/planta-shiitake-60-caps), 58 g at [Ebneyamin](https://ebneyamin.ir/Store/%DA%A9%D9%BE%D8%B3%D9%88%D9%84-%D8%B4%DB%8C%D8%AA%D8%A7%DA%A9%D9%87-%D9%BE%D9%84%D8%A7%D9%86%D8%AA%D8%A7-60-%D8%B9%D8%AF%D8%AF%DB%8C/), 70 g at [GeneSabz](https://genesabz.com/product/26450/shiitake-caps). | **Blocked:** conflicting values; source descriptions disagree on container material (glass vs plastic). |
| پودر شیر نوتری درینک نوتریشیا ۴۰۰ گرمی / `fd391da8-0eca-40af-8d40-c0296fc536a7` | 400 g is net declared powder content; no evidence of retail container/shipping-package tare. | **Blocked:** cannot substitute net contents for gross weight. |
| پودر پروتئین وی گلد دوبیس ۲۲۷۰ گرمی / `2448abeb-760e-4438-904a-93528ffb7b18` | 2270 g is declared net content; no validated container/tare mass for this package. | **Blocked:** cannot substitute net contents for gross weight. |

No conflicting, net, or inferred numbers were written into `sku.weight_g`. This is an explicit data-quality gate, not a failed import. The provider's shipping cost would be incorrect and misleading if guessed grams were committed.

## Required evidence and action

1. Request a **measured packed SKU weight in grams** or a supplier **gross shipping weight** with product barcode and package-size identity. For liquids, account for bottle mass. For powders and jars, account for container mass. Confirm variants/flavor/size.
2. Use `node --env-file=.local/api.env apps/api/scripts/export-shipping-weight-template.mjs` for the full missing SKU register.
3. Fill `verified_weight_g` and `evidence_source` only for validated rows; dry-run `import-verified-shipping-weights.mjs` before guarded `--apply` to the **local development database**.
4. Leave missing-weight quotes unavailable until shipping carrier reconciliation. Do not auto-enable Tipax to conceal this data gap.

**Verified new packed SKU weights from public evidence in this audit: 0.** This is the highest defensible import count from the directly available and non-contradictory source evidence; most web pages report net contents or conflicting merchant metadata, not gross packed weights.
