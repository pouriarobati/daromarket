# Compact mobile category rail — 2026-10-28

Owner-approved follow-up to category-rail-visibility-2026-10-28: remove the explicit continuation button and make the root cards a little smaller and responsive to available height.

The existing measured basket/navigation boundary remains. Mobile root minimum height now scales from 72 to 88px using available space and root count; artwork scales from 32 to 40px, with reduced vertical padding/gaps. Labels retain their existing font size and can increase card height rather than clip. Long rails still scroll. A noninteractive bottom fade appears only while content remains below, consumes no layout space, and disappears at the end. Desktop root styling and category selection/routes remain unchanged.

Files: CategoryDirectory.tsx, mobile-navigation.css, test-ui-ux-audit.mjs and project status. The browser regression covers 320x568, 393x852, 430x932 and 639x700 with a populated synthetic basket, root touch-target sizes, fade state, final-root selection, basket removal and tablet behavior. Physical-device Safari remains outside this local Chromium coverage. No API, schema, data or payment change.

Validation: Node 24.21.0 / pnpm 12.3.4 frozen install; repository lint; Storefront typecheck; all 196 Storefront tests; Webpack production build; all 10 Chromium 156.0.8078.4 UX browser groups passed. Git publication and live preview checks are recorded separately.
