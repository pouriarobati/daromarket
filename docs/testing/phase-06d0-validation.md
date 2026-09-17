# Phase 06D.0 validation

Completed and corrected: 2026-09-17 (inspection began 2026-09-16). **Phase 06D.0: PASS / Complete. Data contract: PASS. Storefront money-presentation utility: GAP (P1). Scoped Phase 06D implementation readiness: PASS**, with the bounded utility mandatory before price acceptance. A separate implementation request remains required; 06D has not started. These results concern documentation/contract readiness, not a newly tested component or production launch.

Authority: [preserved request](../implementation/phase-06d0-request.original.txt), SHA-256 `f885ea9d1205535813a1a4dbce93a4005304819f8de32e561526858b3fadb203`. Initial tree was clean on expected branch `phase/06d0-product-discovery-rules`, HEAD `92701253520a447c8bfe70f4f6acf087afcb0750`. No branch switch, commit, remote change or deployment.

Correction authority: [human money/ownership review](../implementation/phase-06d0-correction.original.txt), SHA-256 `5e79695a7ad1968fadd1a2de30aee878dc951787d2b5e960c6bb017d86db54ed`. The correction started with the preceding uncommitted 06D.0 work present; it was preserved and amended, not reset or described as a clean correction entry.

## Contract conclusions

[Contract](../product/product-discovery-contract.md), [matrix](../product/product-discovery-decision-matrix.md) and [DDR-0002](../decisions/design/0002-product-discovery-semantics.md) close all 31 tasks. Actual OpenAPI/generated types and runtime source were inspected; future endpoints in narrative documentation were not mistaken for available operations.

Essential current facts are all supplied: Catalog identity/title/slug authority, routing-policy canonical `path`, Catalog/Media primary-first ready image, Pricing selling/comparison IRR Money, Inventory selected-offer availability. Routing/SEO uses authoritative Catalog identity/slug without independently owning/mutating identity; existing RouteClaim persistence/workflow is unchanged. Optional Brand is a nullable relation. API supplies offer and sequence; `updated_at DESC, id DESC` is only observed current backend fallback ordering, not business-approved category, New, popularity, merchandising or SEO ranking. Current simple-SKU scope has no essential A-class API-data gap. Null price/stock states and unexpected media failure have truthful dispositions.

Authoritative source money remains exact IRR; the approved Storefront display unit is Toman (Admin presentation also Toman where applicable). The backend-only helper establishes **P1 — IMPLEMENTATION PREREQUISITE / SHARED PRESENTATION UTILITY GAP**, not a fallback display-unit choice. The existing boundaries permit a pure Storefront-shared presentation utility consuming allowed generated Money types; no new workspace or unresolved business rule is necessary to begin implementing this bounded work. Exact centralized conversion and boundary tests are mandatory before price acceptance; if an unresolved architecture decision is discovered, readiness becomes FAIL. No utility is implemented now.

The `قیمت پایه` label remains only because Pricing and executable OfferView explicitly expose `priceBasis=base_sellable`; it is not a renamed selling field or final payable claim. Valid comparison is strictly greater than current selling in authoritative IRR, then formatted through the same Toman boundary. No discount/sale/savings implication or percentage. Availability remains independent of price; zero-stock discovery and PDP-only navigation are preserved. B limitations concern permissive schema edges, nullable media and the existing Price early return hiding stock when selling is absent. P1 is mandatory work, not one of those safely omitted B limitations.

## Validation performed

Reproducible offline gate:

```text
python scripts/validate-phase06d0.py
git diff --check
git diff --name-only 92701253520a447c8bfe70f4f6acf087afcb0750 -- apps packages infrastructure package.json pnpm-lock.yaml pnpm-workspace.yaml
git status --short
```

The dedicated [validator](../../scripts/validate-phase06d0.py) uses Python standard library and Git only. Historical validators remain byte-preserved and are not rerun under a different phase baseline. It reuses only the existing Markdown anchor helper, without invoking any historical main gate.

Initial pre-correction gate evidence (historical): **451 protected baseline paths, 295 source/filter checks, 2,232 local links, 61 anchors, 28 four-lens decision rows and 31 task mappings — PASS**. That initial raw-byte comparison confirmed 451 unchanged tracked files and seven existing-document edits. These counts record the earlier scope, not the corrected gate below; they do not reinstate the withdrawn IRR-display decision.

| Check | Result / evidence boundary |
| --- | --- |
| Initial Git branch/HEAD/status | Expected branch, clean tree and baseline recorded above |
| Mandatory document/source inspection | AGENTS, README/status, relevant ADRs, 03.5/owner contracts, 05 implementation/validation, canonical component/tokens/responsive/accessibility/SEO, 06B/06C validation and implementation plan read |
| Actual API/DTO inspection | OpenAPI ProductCard/OfferView/Money/MediaView/CategoryPage/ProductPage plus generated types; four executable public operations; backend workflow, owner reads/publication/media and Storefront/Admin renderers inspected |
| Documentation validation | Local Markdown paths/anchors, tables, fences and trailing whitespace checked; all passed |
| Decision coverage/consistency | 30 four-lens matrix rows and all 31 task mappings checked, including new utility and URL ownership rows; corrected contract/DDR/plan/design annotations/current handoffs agree |
| Source/brief preservation | Exact supplied brief hash; protected baseline documents/references and Git-filter checks passed |
| Runtime and dependency freeze | Combined phase changes constrained to 15 documentation/brief files and one offline validator; apps/packages/infrastructure/lockfile/manifests unchanged against initial HEAD |
| Byte preservation | Phase-entry tracked-file hashes and correction-entry hashes including untracked 06D.0 work checked; changes limited to intended documentation/tooling, with runtime, prior-phase evidence, original source assets and dependency bytes preserved |
| Git hygiene | git diff --check passed; status reviewed, no staged changes or commits |

The ignored local `test-results/phase-06d0/before.json` captures phase-entry tracked-file SHA-256 values; `test-results/phase-06d0-correction/before.json` additionally captures all Git-visible files at correction entry, including untracked deliverables. These are local supplemental evidence, not required for the repository's offline gate. No credentials or production data were read or copied.

## Final money and ownership correction

Correction status: **PASS**. The original business analysis is retained with the following corrected acceptance boundaries:

| Review item | Corrected result |
| --- | --- |
| Canonical Money | IRR remains persisted/commercial/API/domain truth; exact decimal-string tuple unchanged |
| Display unit | Storefront Toman through central presentation boundary; Admin Toman where applicable; no public IRR workaround |
| Formatter | P1 GAP must be resolved/tested during 06D before accepting prices; no implementation now or new workspace preselection |
| Base label | Retained only for the evidenced priceBasis=base_sellable; no new BasePrice or payable concept |
| Comparison | Valid authoritative comparison > selling; shared Toman formatting, no promotion or percentage claim |
| Ordering | Observed current backend fallback only; no business-approved ranking inferred |
| URL authority | Catalog identity/slug; routing/SEO canonical URL policy; existing guarded persistence/workflow preserved |
| Data versus utility | Data PASS separately from utility GAP; implementation readiness PASS for bounded prerequisite, not completion |
| Consistency | All conflicting 06D.0 rules replaced; canonical token/conflict wording aligned. Original Phase 05/06A evidence of IRR rendering remains historical, not a ProductCard target |
| Scope | Documentation and offline validator only; no runtime, formatter, ProductCard, dependencies or runtime suite |

The correction reruns the documentation validator (including local links and regression checks), searches current/historical design handoffs for conflicting money rules, inspects Git diff/status, and verifies byte/dependency/runtime preservation. Historical 06B allowances in the implementation plan and original Phase 06A mapping/RTL observations are explicitly historical and do not authorize an IRR ProductCard.

Executed correction results: **449 protected baseline paths, 293 source/filter checks, both exact brief hashes, 2,242 local links, 61 anchors, 30 decision rows and 31 task mappings — PASS**. Added regression checks confirm the IRR-data/Toman-display split, mandatory P1 acceptance gate, evidenced price basis, Catalog/URL ownership, observed fallback ranking and absence of withdrawn canonical IRR-display rules. The broader text search found only authoritative IRR source rules, explicitly rejected workarounds and historical runtime evidence; no remaining ProductCard IRR target rule.

Correction-entry byte comparison: **451 files unchanged**, exactly **13 intended documentation/validator edits** and **one new preserved correction brief**. Phase-entry comparison: **449 tracked files unchanged**, exactly **nine existing-document edits** across the full phase. Runtime/manifests/lockfile diff is empty; branch/HEAD/index are unchanged. No build, browser, component/backend tests, migrations or E2E ran.

## Task coverage

All references below point to the [contract](../product/product-discovery-contract.md) unless another artifact is named. This table records review coverage, not application tests.

| Task | Decision / artifact coverage |
| --- | --- |
| T01 | Purpose, states and input: presentation only |
| T02 | Field ownership matrix with actual field paths, requiredness and fallbacks |
| T03 | Canonical hierarchy and action: Brand/title, prices, independent status, same DOM order |
| T04 | Canonical hierarchy and action: real PDP anchor, no commerce CTA |
| T05 | Availability and zero stock: exact Persian enum labels and outage distinction |
| T06 | Price and comparison: authoritative IRR, mandatory Toman boundary/P1, evidenced base label, zero/invalid/missing handling, directionality |
| T07 | Price and comparison: LIMITED comparison fact, deferred discount amount/percent/badge |
| T08 | Badge taxonomy and merchandising: supported/deferred/prohibited classifications |
| T09 | New deferred; timestamp/event/window ambiguity explicitly preserved |
| T10 | Bestseller and Popular separated; future commercial versus behavioral authority |
| T11 | Featured deferred; no isFeatured field or existing Admin workflow |
| T12 | Ordering, relationships, Admin and analytics: observed backend fallback only, future query/ranking ownership |
| T13 | Related, Alternative, Recommended each deferred with distinct future semantics |
| T14 | Factual catalog discovery only; no medical claim generation or substitution advice |
| T15 | Brand optional authoritative secondary identity; no manufacturer inference |
| T16 | Media, accessibility, SEO and responsive presentation: primary contain, alt, derivatives, failures |
| T17 | Published zero-stock remains visible with independent valid price and PDP link |
| T18 | Missing data and quality handling: normal fallbacks versus diagnostics/upstream incidents |
| T19 | SSR real canonical title anchors; page-owned metadata and truthful HTTP semantics |
| T20 | Semantic article/list/heading, named link, price/status order, focus/44px/RTL/reflow |
| T21 | Canonical 48/64/80rem and grid fit; identical facts at every width |
| T22 | One canonical ProductCard; no speculative variants |
| T23 | Existing generated ProductCard input, not backend entity or duplicated view model |
| T24 | Data sufficiency PASS; presentation utility GAP/P1 required before acceptance; no A API-data gaps; B limitations and C future capabilities |
| T25 | Existing Admin authority inspected; future curation/campaign/editorial implications only |
| T26 | Analytics capture/names/schema remain undefined/deferred |
| T27 | Dedicated four-lens decision matrix with all required columns/topics |
| T28 | DDR-0002: context, decision, alternatives, consequences and trade-offs |
| T29 | Revised implementation plan: exact narrow 06D components, exclusions and verification |
| T30 | Existing category item/grid integration only; final PLP remains 06E |
| T31 | Search, curated navigation, Cart, Account, bottom navigation and Footer deferrals retained |

## Cross-functional review

Founder/Product: useful simple card and clear phase gates. Technology: existing owner-composed data, generated contracts and no frontend ranking/commercial duplication. Marketing/SEO: real crawlable identity without invented demand/discount/clinical claims. Sales/Commercial: exact base price, independent inventory and no unavailable purchase promise. These are structured assessments recorded in the matrix, not human attendance or approval claims.

## Files created and updated

Created across 06D.0: Product Discovery contract and matrix, DDR-0002, original and correction briefs, this report and offline validator. Updated: AGENTS.md, README.md, project status, decision index, canonical card/component/tokens annotations, design conflict register and implementation plan. Prior phase validation reports, original design/source bytes and architecture/domain/API contracts remain unchanged.

## Violations and limits

No ProductCard implementation, component/CSS/runtime/API/database/migration/domain/Pricing/Inventory/Catalog/Search/Admin change. No duplicated money or Inventory logic, frontend ranking, invented merchandising meaning, unauthorized badge, Search/Cart/Account/checkout/payment feature or dependency change. No application installation/build/typecheck/component/backend/integration/E2E/browser/migration/Outbox/worker/S3 suite executed. The new Python script is offline documentation tooling only.

No live catalog completeness, new runtime correctness, visual baseline approval, full accessibility conformance, legal/medical review or production readiness is claimed. Human review remains before separately authorizing **06D — Production Product Discovery & ProductCard**. Do not start automatically.
