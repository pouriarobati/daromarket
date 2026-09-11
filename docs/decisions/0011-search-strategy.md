# 0011 — PostgreSQL Persian search

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/search-cache-jobs.md); [version/support evidence](../architecture/technology-research.md).

## Context

Phase 01 observed about 1,754 shop results, Persian/Arabic pair equivalence, failed sampled typo and unverified autocomplete.

## Decision

MVP PostgreSQL normalized retrieval projection + pg_trgm; dedicated engine deferred.

## Alternatives Considered

Meilisearch/Typesense; OpenSearch; unnormalized database LIKE over raw content.

## Reasons

SEARCH-001/002/003 require reliable Persian equivalence and scoped results; SEARCH-004 does not yet mandate advanced relevance infrastructure. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Less linguistic sophistication; query limits/index tuning/corpus testing and synchronous ordinary projection participation required. Any asynchronous indexing path needs a Phase 03 approved numeric discovery-lag bound and breach behavior; this never grants stale commerce authority.

## Consequences

Phase 03 designs an explicit Search Projection for title/brand/category/useful SKU/searchable attributes and a versioned Persian corpus covering Yeh/Kaf, Unicode, diacritics, whitespace, ZWNJ, digits and mixed Latin case. Preserve meaningful distinctions and originals. Search supplies candidate IDs/ranking; one primary commerce read snapshot supplies current customer-facing facts before commercial filters/counts/sort/pagination. Rebuild/catch up with revision guards; asynchronous indexing uses transactional outbox → relay → pg-boss with idempotent consumers. Unavailable authoritative price/inventory never falls back to projection values.

## Revisit When

Revisit PostgreSQL-only search when approved relevance, typo tolerance, autocomplete latency, catalog-scale/query-load targets or operational freshness/maintenance evidence exceed its defined capabilities after index/query tuning. Phase 03 specifies the corpus and measurable budgets; compare a proposed engine against that evidence and preserve authoritative offer hydration. A hypothetical larger catalog alone is insufficient.
