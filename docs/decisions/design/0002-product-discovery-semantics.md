# DDR-0002 — Product Discovery semantics before ProductCard

Date: 2026-09-17. Status: **Defined under the authorized Phase 06D.0 decision phase; complete for human review before separately authorized 06D implementation.** This product/presentation decision follows the [DDR convention](0001-canonical-recovered-specification.md); it does not replace architecture ADRs or claim new human sign-off.

## Context

Phase 06D requires a reusable ProductCard. Current Catalog/Pricing/Inventory/Media and the validated simple-SKU Storefront supply the essential discovery facts. Recovered design direction also mentions discounts and merchandising, whose business authority cannot be invented in React. The [preserved brief](../../implementation/phase-06d0-request.original.txt) authorizes decisions/documentation only.

The [human correction](../../implementation/phase-06d0-correction.original.txt) restores the approved money direction: IRR is canonical domain/API money; Toman is Storefront-facing presentation and Admin-facing presentation where applicable. The earlier decision to retain public IRR in 06D was withdrawn. A missing utility cannot change an approved business decision.

## Decision

Adopt the [Product Discovery contract](../../product/product-discovery-contract.md) and [cross-functional matrix](../../product/product-discovery-decision-matrix.md). Reuse the existing generated ProductCard DTO and API-selected offer/sequence. Catalog owns Product identity/slug data, Brand relation, primary relation and public admission; routing/SEO policy determines the canonical public URL from authoritative identity/slug under the approved route contract, without independently mutating Catalog identity. Existing RouteClaim storage/workflow is unchanged. Media owns ready derivatives, Pricing exact Money, and Inventory availability. No card-level commercial logic, URL-policy duplication or independent data fetch.

Use one canonical image/optional Brand/full title/comparison/price/availability card and a real PDP anchor. Authoritative exact IRR flows through the central presentation boundary to Persian-formatted Toman. A type-safe reusable Storefront-safe utility is a mandatory 06D prerequisite before price acceptance; no public IRR workaround or new package is preselected. Exact 10:1 conversion and once-only Pricing quantization follow the existing Money contract, with no float math or card-specific policy. The label قیمت پایه is justified only by current priceBasis=base_sellable; it does not create a new price field or final payable. Allow only neutral strictly-greater valid comparison in Toman, not prior-price strike, savings math, percentage or a discount badge. Unknown/missing states stay distinct; zero-stock Products remain discoverable. Publication, eligibility and stock never imply purchasing.

Observed current backend fallback ordering is `updated_at DESC, id DESC`. It is not business-approved category ranking, New, popularity, merchandising or SEO priority. Cards preserve supplied order without interpretation; future ordering belongs to the appropriate query/discovery contract.

Only availability has supported status semantics now. Defer New, Bestseller, Popular, Featured, Recommended, Special Offer, Campaign, Exclusive, reviews and relationship sections. Prohibit urgency/limited-stock or medical badges without new contracts. Future ranking/curation/analytics requires named domain authority and governable Admin/data workflows; no Product booleans or frontend arrays.

## Alternatives considered

| Alternative | Assessment |
| --- | --- |
| Frontend-owned badges/ranking/percentage math | Rejected: creates unsupported commercial meanings and inconsistent owner truth |
| Generic Product flags such as isFeatured | Rejected: bypasses definition, permission, audit, expiry and future collection ownership |
| Implement backend-owned explicit merchandising now | Correct future direction but rejected for this scope: lacks business decisions and implementation authorization |
| Defer every commercial field | Rejected: current authoritative price/stock/comparison facts can already be presented truthfully |
| Import backend formatter or add conversion inside ProductCard | Rejected: forbidden app imports or scattered card-specific policy |
| Ship public IRR because the shared formatter is absent | Rejected by human correction: implementation convenience cannot override approved Toman presentation |
| Resolve the shared presentation utility within 06D | Required: bounded pure/type-safe utility using allowed generated types and the central Money contract; verify boundary tests, without preselecting a new workspace |
| Wait for every marketing capability | Rejected: nonessential semantics are not ProductCard readiness blockers |
| Render current facts and defer unsupported meanings | Selected: sufficient useful discovery with explicit extension gates |

## Consequences

Phase 06D.0 is Complete (PASS). Data contract PASS; Storefront money-presentation utility GAP (P1); implementation readiness PASS because the utility can be bounded within existing presentation/import architecture without a new unresolved business rule. P1 must be implemented/tested before price acceptance, not omitted as a B fallback. If centralization proves to need an unresolved architecture decision, readiness becomes FAIL. No A-class essential API-data gap was found. Nullable inputs, permissive schema edges, comparison meaning and the existing hidden-availability-on-unpriced presentation issue retain safe B dispositions. No runtime repair or formatter implementation occurs now.

After separate authorization, 06D must resolve P1, build presentation primitives and replace only the card loop/grid in the existing real category listing for validation. Final PLP hierarchy/filters/sort/pagination redesign belongs to 06E. No Home/Search/Cart/Account/curated navigation/mobile bottom navigation/Footer expansion, domain/API/schema/Admin/dependency change or analytics capture is included. See the [implementation plan](../../implementation/design-implementation-plan.md#06d---product-discovery--productcard).

## Trade-offs and review

Fewer promotional treatments limit marketing flexibility while preserving factual accuracy. Central Toman presentation requires a small tested utility before acceptance; it does not change authoritative IRR or defer the approved display unit. A neutral comparison amount does not promise an actual discount. Missing-media fallback maintains usability while diagnostics preserve accountability to publication rules. The observed fallback sequence is preserved without granting it business-ranking approval.

The matrix assesses every material decision through Founder/Product, Technology, Marketing/SEO and Sales/Commercial. Their review conclusions are a structured assessment, not meeting minutes or signed approvals. Future changes must amend this record/contract with owner evidence, API/Admin implications, safe failure/expiry rules and all four impacts before implementation. Historical source bytes and prior acceptance evidence remain preserved.
