# Storefront Persian Typo-Tolerant Search

Date: 2026-10-05

Status: **Implemented for SF-BL-028**.

## Scope

This slice improves Persian search recall for common misspellings while keeping deterministic precision guards and the existing canonical Search/PLP contract.

## Decision

The persisted Search normalization contract remains `fa-search-v1` so the active Search projection does not become invalid or require an unsafe silent reindex. Typo-tolerant ranking is versioned separately as `fa-relevance-v2`.

The existing normalization already handles Arabic/Persian ya/kaf variants, Persian/Arabic digits, case folding, whitespace normalization and half-space-to-space alternate search terms. This slice adds controlled trigram/word-similarity matching on top of that stable normalized projection.

## Relevance model

Exact title, title prefix and full-text matches retain higher priority than typo matches.

Typo matching is disabled for queries shorter than five non-space characters because short fuzzy queries have a high false-positive rate.

For longer queries, the threshold becomes gradually more permissive:

- 5 characters: word similarity >= 0.68 and whole similarity >= 0.24.
- 6-7 characters: word similarity >= 0.50 and whole similarity >= 0.16.
- 8-10 characters: word similarity >= 0.46 and whole similarity >= 0.14.
- 11+ characters: word similarity >= 0.42 and whole similarity >= 0.12.

A typo candidate must pass **both** the word-similarity and whole-similarity floors. This avoids accepting a locally similar token when the overall query is unrelated.

The same bounded relevance profile is reused by Product search and Header autocomplete. Category/Brand autocomplete remains prefix-first and uses the same guarded typo profile as a fallback.

## Examples evaluated

The profile is designed to recover cases such as:

- `ویتامن` -> `ویتامین`
- `پروتیین` -> `پروتئین`
- `ضد افتاب` -> `ضد آفتاب`
- `مرطوب کننذه` -> `مرطوب کننده`
- spacing/half-space variants already covered by the existing alternate normalized terms.

Short ambiguous terms remain exact/prefix/full-text only.

## Validation

- Changed-file ESLint: PASS.
- API typecheck: PASS.
- API unit tests: **31/31 PASS**.
- Search autocomplete/typo integration test: PASS against PostgreSQL 18, including typo recovery and an unrelated-query precision guard.
- Full integration suite: **7/8 PASS**; the Search test passes. The unrelated pre-existing `product-slice.test` fails during staff MFA verification with HTTP 500 before reaching Search behavior.
- Contract generation/build invoked by the integration runner: PASS.
- Repository diff/integrity checks are required before publication.

## Performance and safety

The catalog already has trigram support for Product titles and active Category/Brand names. Fuzzy matching is bounded by query length and thresholds; no arbitrary client threshold is accepted.

This feature does not change canonical URLs, pagination semantics, indexing policy, price/inventory authority, or analytics payload policy.

## Result

SF-BL-028 is implemented. The next Search/discovery item is SF-BL-029 Discovery facet expansion.
