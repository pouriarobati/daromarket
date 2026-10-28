# Subcategory titles and artwork captions — 2026-10-28

Small mobile category panels forced three columns and mixed Persian/Latin text in one RTL flow. Category tiles now use two columns below 480px, a readable 0.8rem title, and a separate isolated LTR line for a trailing Latin translation. Catalog names, full accessible link names and routes are preserved; no truncation or taxonomy mutation is introduced.

Artwork retains existing assets and adds live text captions inside a rounded image frame. Known long names have conservative short captions (e.g. Whey -> وی, women's supplements -> بانوان, skin/hair -> پوست و مو); unknown categories retain their full Persian name. Captions are hidden from assistive technology because the link already exposes the complete name. The text remains sharp at zoom and does not alter the stored media. Image selection now requests 96px, matching the larger tile artwork. Mobile root rail/basket clearance remains unchanged.

Changed: CategoryDirectory.tsx, mobile-navigation.css, ux-polish.test.tsx, test-ui-ux-audit.mjs and project status. Browser checks cover bilingual label containment and two-column geometry. The basket-removal regression now waits for the populated basket and measured pane boundary before capturing its starting height, avoiding a hydration race.

Visual preview with the real local catalog covered bodybuilding, hygiene and supplements at 320, 393, 430 and 768px, including loaded artwork. This is local Chromium evidence, not physical-device Safari verification. No backend, data or clinical/product claims were changed.
