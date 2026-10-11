# Daromarket — Logo D asset contract

These are authored vector assets (not embedded raster images or automated PNG tracing). The identity is green, with a white health cross, a leaf and a thin red accent.

| File                               | Usage                                                     |
| ---------------------------------- | --------------------------------------------------------- |
| `daromarket-emblem.svg`            | Primary full-color icon in header/footer, at >= 40 CSS px |
| `daromarket-emblem-small.svg`      | Bottom navigation (56 px), favicon, UI at 16–40 px        |
| `daromarket-emblem-mono-green.svg` | Green single-ink usage on light surfaces                  |
| `daromarket-emblem-mono-black.svg` | Black single-ink prints                                   |
| `daromarket-emblem-reversed.svg`   | White symbol on a dark solid surface                      |

Colors: identity green `#006A49`, leaf `#36B74D`, red accent `#ED3542`. These are identity colors; storefront interactive action colors remain their own design-system tokens.

The Persian wordmark is rendered as real text alongside the SVG emblem in header/footer to preserve readability, localization, accessibility, and consistent fonts. In the mobile bottom navigation it stays directly below the circular mark.

- Keep emblem aspect ratio at 1:1 and preserve sufficient whitespace; never stretch or mirror.
- Use icon-only at favicon sizes. Do not shrink the Persian wordmark to 16–24 px.
- Never recolor the white cross or add a raster version inside an SVG.
- `app/icon.svg` and `app/apple-icon.png` are derived from the small-size asset. Regenerate the Apple icon if the small vector is modified.
- This is the reviewed minimalist D direction; additional brand/legal clearance, if required, is a separate release gate.
