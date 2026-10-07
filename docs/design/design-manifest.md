# Design manifest

Inventory date: 2026-09-14. Phase 00 inspection below is retained as history.

Current update: 2026-10-07. **Recovered canonical UX specification count: 1 (R01, two representations). Component-scoped approved conversation visual references: 1 (V01, Quick PDP).** The historical zero-source counts below describe earlier intake only. See [source authority](source-of-truth.md), [Quick PDP target](quick-pdp-target.md) and [DDR-0001](../decisions/design/0001-canonical-recovered-specification.md).

## Approved component visual V01 — Quick PDP

| Field | Verified record |
| --- | --- |
| Source | User-supplied Quick PDP concept image in the Daromarket project conversation on 2026-10-07 |
| Approval | User explicitly designated the concept as the Visual Reference / Target Design for Quick PDP |
| Scope | Mobile Product Quick View presentation and hierarchy only |
| Authority | Supersedes the prior Quick PDP implementation presentation; subordinate to current domain/API/security/accessibility contracts |
| Repository preservation | The binary conversation attachment is not copied into the repository; the approved hierarchy and constraints are preserved in [quick-pdp-target.md](quick-pdp-target.md) |
| Key visible direction | Large hero media, floating Wishlist/Close, breadcrumb, title/subtitle, semantic chips, facts, benefit surface, DaroTime surface, sticky price/actions, primary Add-to-Cart on the right |
| Prohibited inference | No fabricated Product claims, labels, benefits, price, discount, stock, urgency or campaign timing |

## Phase 06A.2 recovered source R01

| Field | Verified record |
| --- | --- |
| Working source | [daromarket-redesign-project-definition.md](../../references/design/spec/daromarket-redesign-project-definition.md), Markdown, 80,231 bytes |
| Archival original | [daromarket_redesign_project_definition_2026-09-10.docx](../../references/design/source/daromarket_redesign_project_definition_2026-09-10.docx), DOCX, 77,746 bytes; original filename preserved |
| Working SHA-256 | `5301a80c60e1027f9a25024974b922edfb6b4a797f0c13b66fe56010658cc343` |
| Archival SHA-256 | `42bbdac0f6494ff3a59ebaec47bf31e0283122c379c930782c76565d27dabc3d` |
| Document identity | Cover title: گزارش جامع بازطراحی و پیاده سازی دارومارکت; body states snapshot 10 September 2026 and version 1.0 |
| File metadata | DOCX core revision 1, creator OpenAI; created/modified both 2013-12-23T23:15:00Z. These conflict with the body date and are not treated as reliable creation/recovery dates or approval evidence |
| Intake provenance | Both files already tracked at clean commit `360f4d7e9282e27b23d4968e06fa8ed865ffa2c4`; user identifies them as recovered in the [preserved 06A.2 request](phase-06a2-request.original.txt). Prior export/conversion tool and human approval chain are Unknown |
| Classification / authority | Approved / Recovered Product & UX Design Specification, under current 06A.2 authorization for valid UX/UI direction; subordinate to current architecture/domain/API/runtime |
| Scope | Persian/RTL, typography direction, accessibility/touch, trust, navigation, discovery, Homepage/PLP/PDP, content presentation and SEO-conscious behavior; §6/7/9/10/15/17 primary design locators |
| Viewport / visual status | Prose specification, no raster/frame dimensions, no final screen; 0 embedded media files in DOCX. No pixel-perfect PNG/Figma approval |
| Limitations | Historical stack and some publication/content rules conflict with current decisions; statistics and medical/legal assertions not revalidated. Exact hex/type sizes/spacing/breakpoints/geometry absent |

### DOCX to Markdown fidelity check

Executed direct ZIP/OOXML text comparison, no OCR or archival modification. Found 33 tables, 1,332 paragraphs, 1,292 nonempty normalized paragraphs, no tracked insertions/deletions and no embedded media. After removing Markdown syntax, repeated link destinations and whitespace/formatting markers, **1,291 paragraphs match in order**, including table cells, design requirements, backlog IDs and all 27 references. The sole omitted paragraph is the cover title recorded above. No remaining trailing normalized text follows the matched final paragraph.

Result: **PASS as a qualified faithful working representation of body requirements**, not an exact transcription of cover/layout. Both source bytes remain unchanged; the cover title is supplied here rather than silently patching the working source. Verification checks paragraph order and source hashes; it does not certify DOCX pagination/fonts, external citations, crawl counts or original clinical/legal approval. Reproduce with [Phase 06A.2 validator](../../scripts/validate-phase06a2.py); [input snapshot](../testing/phase-06a2-input-snapshot.json) preserves baseline source hashes.

### Derived canonical documents

[Canonical principles](canonical-design-principles.md) index normalized requirements; [tokens](canonical-design-tokens.md) explicitly label new values; [component specification](canonical-component-spec.md) and page specs supply new controlled behavior. These are derived design specifications, not archival screens. The [conflict register](design-conflicts.md) records excluded recommendations without altering R01.

## Inspection scope and result

Observed: The complete workspace at the start of Phase 00 was empty, including hidden-file inspection. The supplied attachment directory contained only `pasted-text.txt`, the task brief. No PNG, JPG, WebP, SVG, PDF, Figma file/export, design screenshot, UX flow, annotation, or mobile/desktop screen was supplied in these inspected locations.

Design asset count: **0**. There are no asset records to classify or originals to move, rename, resize, or recompress. [Design references](../../references/design/README.md) is prepared for future intake. The task brief is preserved separately under [external references](../../references/external/README.md); it is not a design asset.

Confirmed: The brief states that supplied approved final designs will be the visual source of truth. Unknown: which assets exist elsewhere, their approval status, and their intended coverage. No unavailable asset is treated as reviewed or approved.

## Fields required for future asset records

For every actual supplied design source, record:

- Canonical project filename and relative link.
- Original filename and original supplied location/provenance.
- File type.
- Page/page-type, if known.
- Viewport/device, including dimensions if known.
- Desktop/mobile/tablet/unknown classification.
- Design status and evidence of approval, if known.
- Important visible sections, based on inspection.
- Related screens, with links when available.
- Source-of-truth status and evidence.
- Uncertainties and assumptions.

Use **Confirmed** for explicitly established information, **Observed** for directly inspected content, **Inferred** for interpretations, and **Unknown** for unavailable information. A filename alone does not establish approval. Keep an uncertain file's original name and classify it as unidentified. Record original and canonical names if an evidence-based rename improves discoverability.

Preserve original bytes. When organizing later assets, verify source and destination hashes so renaming or copying cannot conceal content loss. Do not create records for imaginary screens.

## Phase 06A inspection and source register

**Approved design asset count: 0. Supplied final visual source count: 0. Local supporting screenshot count: 4.**

Observed: the current attachment directory `7970be92-f7c3-40c1-93f8-736407760146` contains only `pasted-text.txt` (27,420 bytes). Its exact bytes are preserved as [phase-06a-request.original.txt](phase-06a-request.original.txt); classification: request/design-intake specification, no visual screen, no viewport, not visual source of truth. The request describes expected approved designs but identifies no actual asset as approved.

Inspected `references/design/` (README only at entry), tracked/nonignored workspace filenames, and a recursive visual/archive scan including ignored `test-results/`. Excluded technical dependency/build/private directories: `.git`, `node_modules`, `.tools`, `.local`, `.next`, `dist`, `.pnpm-store`. No user design location was supplied outside the attachment and repository. Historic current-site HTML captures remain discovery evidence, not target designs. Four PNGs were found in ignored test output and visually inspected individually. No originals were copied, renamed, transformed or regenerated; no derived images were created. Sources that may exist elsewhere remain Unknown.

### Actual local supporting files (not final sources)

Canonical workspace path equals the original path below; original filename is its final path segment. These files are ignored and optional on another checkout. Paths are deliberately not portable source links; metadata and SHA-256 are preserved in the [input snapshot](../testing/phase-06a-input-snapshot.json). Their absence on another checkout must not be mistaken for loss of an approved source.

| ID | Canonical workspace path / original filename | Type / classification / screen | Raster dimensions (Confirmed) | Device / viewport evidence | Approval / source of truth | Visible sections (Observed) | Related / ambiguities |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L01 | `test-results/admin-routing.png` / `admin-routing.png` | PNG; functional test output; Admin not-found | 390 × 844 | Mobile test viewport 390 × 844 | Unknown approval; No | English Page not found message | L03; not a designed production error screen |
| L02 | `test-results/phase05-admin-desktop.png` / `phase05-admin-desktop.png` | PNG; functional test output; Admin Product editor | 1280 × 4398 | Desktop; full-page raster height is not viewport height | Unknown approval; No | Header, Catalog/logout, published Product, edit form, SKU, base price/history, zero Inventory/adjustment/history, Media/alt/primary/detach/upload, SEO, readiness warnings, eligibility, unpublish | L03; test data differs between captures; cannot compare numerical values as visual variants |
| L03 | `test-results/phase05-admin-mobile.png` / `phase05-admin-mobile.png` | PNG; functional test output; Admin Product editor | 390 × 4151 | Mobile test viewport 390 × 844; full-page capture | Unknown approval; No | Same functional groups as L02; updated price and stock; stacked controls | L02; no final mobile navigation or interaction specification |
| L04 | `test-results/phase05-storefront-mobile.png` / `phase05-storefront-mobile.png` | PNG; functional test output; Storefront PDP | 390 × 844 | Mobile test viewport 390 × 844 | Unknown approval; No | Brand link/header, breadcrumb, Product title, test image, Brand, base price in IRR, unavailable message, online purchasing disabled | No desktop PDP partner; test image is not a production media asset |

Provenance: [E2E capture code](../../scripts/foundation/e2e.mjs) and [Phase 05 validation](../testing/phase-05-validation.md). These are local generated outputs; their current hashes prove preservation during this task, not that a particular runtime revision generated them. No token extraction uses them.

### Final-source record contract

On receipt append one record per real asset: ID, canonical repository path, original filename/location, file type, screen classification, exact raster/frame dimensions with units, device class, approval evidence/status, source-of-truth status, visible sections, related source IDs, notes/ambiguities and SHA-256. Screenshot dimensions are not automatically CSS viewport dimensions. Link each source to coverage, screen analysis and component/token evidence. Preserve unknowns; do not invent canonical filenames for absent screens.
