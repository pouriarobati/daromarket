# Storefront Header and Search V2

Date: 2026-10-04

Status: **Implemented for SF-BL-016**.

## Scope

This slice redesigns the shared Storefront Header/Search shell without changing Search query semantics, navigation ownership, Cart state, authentication behavior, SEO routes or analytics contracts.

## Changes

- Replaced bespoke Header search/account SVGs with the shared Lucide icon set already used by the Storefront.
- Search is the dominant discovery control while account/cart actions remain compact and legible.
- Mobile keeps brand/account/cart on the first row and gives Search a full-width second row.
- Desktop moves Search into the primary row and exposes the lightweight discovery navigation beneath it.
- Cart badge stays attached to the same shared authoritative Cart quantity state.
- Header focus, hover and active states use the Visual Foundation V2 tokens.
- Header/Search-specific visual ownership was removed from the legacy `storefront-theme.css` integration layer and returned to `shell/shell.css`.

## Responsive behavior

- Under 40rem: compact icon-first account/cart actions, full-width Search row, no desktop discovery nav.
- 40–63.99rem: brand text returns while Search remains on its own row.
- 64rem+: brand, Search and account/cart share the primary row; discovery navigation becomes visible below.

## Preserved contracts

- Native GET Search form and `q` parameter remain unchanged.
- Search remains crawl/navigation safe; no autocomplete or suggestion semantics are introduced in this slice.
- Account and Cart canonical routes are unchanged.
- No bottom navigation is introduced.

## Validation

- Prettier: PASS.
- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**, including shell landmark/navigation and commerce regression coverage.

## Next slice

SF-BL-018 — PLP composition V2.
