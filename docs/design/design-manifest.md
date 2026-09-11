# Design manifest

Inventory date: 2026-09-11.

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
