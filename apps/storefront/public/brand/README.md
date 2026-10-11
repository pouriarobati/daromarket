# Daromarket approved identity — 2026-10-11

## Source of truth

The user-approved logo is the uploaded full-color Persian logo (green leaf/cross, red accent, Persian wordmark). The untouched supplied reference is archived in `docs/brand/approved-logo-source.png`. The previous hand-authored SVG interpretation was **not visually the approved image**. It remains in Git for legacy/reference purposes, but MUST NOT be used as the active Storefront identity.

## Derived public assets

| Asset                      | Use                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `approved-horizontal.webp` | Header and Footer, made from original emblem and Persian wordmark crops without redrawing either |
| `approved-mark.webp`       | Circular Mobile Bottom Navigation emblem                                                         |
| `approved-square.webp`     | Open Graph / social brand fallback with the original vertical composition                        |
| `app/icon.png`             | 256×256 favicon                                                                                  |
| `app/apple-icon.png`       | 180×180 Apple touch icon                                                                         |

Rasterization is intentional: the supplied logo is a PNG. These are resized/cropped image derivatives with the original artwork, _not_ fictional vector tracing. Source artwork is a square on white, so the derived marks are designed for light surfaces and should not be forced onto dark backgrounds without a separate approved treatment. Existing monochrome SVGs are now deprecated.

## Approved phone source

The Production contact page displays `43344359-051` in its explicit telephone block and `09337735451` for tracking. Its Footer also contains the inconsistent 12-digit `051433344359`. Canonical representation here is `+985143344359` / `۰۵۱-۴۳۳۴۴۳۵۹` for the pharmacy, `+989337735451` / `۰۹۳۳۷۷۳۵۴۵۱` for order tracking.

## Change from previous ADR

- Previous: a manually vector-drawn **minimalist D** emblem plus live-text wordmark.
- Reason: user supplied the precise approved artwork, materially different from the SVG.
- New decision: source-derived raster variants and consistent OG / favicon / header / footer / bottom-nav assets.
- Trade-off: image assets instead of resolution-independent vector paths; source and WebP derivatives remain version-controlled; 2x outputs reduce loss at supported sizes.

## Verification

Run typecheck, tests, production build, screenshot parity and phone-link check on mobile and desktop. Preserve origin/CSRF protection on Checkout. Production launch is separate.
