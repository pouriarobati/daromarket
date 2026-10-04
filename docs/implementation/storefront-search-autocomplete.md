# Storefront Search Autocomplete and Suggestions

Date: 2026-10-05

Status: **Implemented for SF-BL-027**.

## Scope

Adds bounded first-party autocomplete to the shared Storefront header search without making the suggestion surface authoritative for price, stock or commercial state.

## Architecture

- Public API operation: `storefront.search.suggestions`.
- Result kinds: Product, Category and Brand.
- Product suggestions read from the active Search projection generation and return only active/visible canonical destinations.
- Category and Brand suggestions return active canonical destinations.
- Query length and per-kind limit are bounded server-side.
- Product ranking prefers exact/prefix matches, then search-vector relevance, then controlled trigram similarity.
- Category/Brand matching uses prefix-first ordering with bounded trigram fallback.
- Dedicated partial trigram indexes support active Category/Brand lookup.
- Storefront requests are debounced and abort stale requests.
- The combobox supports Arrow Up/Down, Enter selection, Escape dismissal and canonical anchor navigation.
- Suggestions intentionally omit price, inventory, discount and other volatile commerce facts.
- Raw autocomplete queries are not emitted as analytics events by this slice.

## UX / AX

- Shared Header search remains a native GET form to `/search`.
- Suggestions appear only for queries with at least two visible characters.
- Loading, empty and recoverable failure states preserve access to full Search.
- The input exposes combobox/listbox semantics with `aria-activedescendant`.
- Each suggestion remains a real crawl-safe canonical anchor.
- The full-result link preserves the typed query.

## Validation

- Contract generation check: PASS.
- Changed-file ESLint: PASS.
- API typecheck: PASS.
- API unit tests: **31/31 PASS**.
- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **69/69 PASS**.
- Storefront test-mode production build: PASS.
- Installed-Chrome Storefront shell/browser suite: PASS across **13 viewports**, including autocomplete keyboard selection and Escape dismissal.
- Full API lint is currently blocked by a pre-existing unrelated `feature-flags/application.ts` unnecessary assertion on main; this feature introduces no lint finding in its changed API files.
- Database integration coverage is added in `search-suggestions.test.ts`; execution still depends on the project test database being available.

## Result

SF-BL-027 is complete for bounded first-party Product/Category/Brand autocomplete. SF-BL-028 remains the next Search capability: Persian typo-tolerant relevance with explicit evaluation cases and precision safeguards.
