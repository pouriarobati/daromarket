# Daromarket Admin UI Reference Specification

Status: Approved reference direction
Date: 2026-09-24
Reference: Owner-provided Snapp Market / Snapp Express Admin screenshots

## Intent

Use the supplied Admin screenshots as the primary Information Architecture and interaction-density reference for Daromarket Admin.

This is not a brand or asset copy. Daromarket keeps its own branding, wording and domain model. The reference is used for:

- layout proportions;
- RTL navigation behavior;
- information density;
- list/search/table patterns;
- builder/editor patterns;
- form grouping;
- action hierarchy;
- status presentation;
- operational workflow discoverability.

## 1. Global Admin Shell

### Desktop layout

- Direction: RTL.
- Sidebar: fixed on the RIGHT.
- Sidebar width target: 288-304px.
- Main workspace begins immediately to the left of the Sidebar.
- Topbar is fixed/sticky across the workspace.
- Topbar height target: 72-80px.
- Content canvas uses a very light neutral background.
- Content width is fluid; do not constrain operational tables to a narrow marketing-style max-width.

### Sidebar visual model

Observed reference characteristics:

- dark navy/charcoal surface;
- high-contrast logo/wordmark area at the top;
- section icons aligned beside labels;
- accordion groups where hierarchy exists;
- active group/route uses a darker filled row;
- sub-items are indented;
- muted inactive/future items;
- vertical scroll independent from the main workspace.

Daromarket requirement:

- Sidebar MUST remain on the right at desktop widths.
- Use physical CSS placement (right: 0) rather than logical inline-end placement to avoid RTL inversion.
- On tablet/mobile it becomes an off-canvas drawer from the right.

### Daromarket Sidebar IA

Current owner preference overrides the exact grouping seen in the reference.

Top-level:

1. Dashboard
2. Catalog Management
   - Products
   - Brands
   - Categories
3. Homepage Management
4. Product Collections
5. Banner Management
6. Landing Management
7. Analytics Dashboard
8. Marketing Dashboard
9. Orders
10. Customers
11. Payments
12. Promotions
13. Staff / Roles / Permissions
14. Audit / Operations

Important:

- Homepage Management is NOT the parent of Product Collections, Banners or Landings.
- Product Collections, Banner Management and Landing Management are independent top-level navigation entries.

## 2. Topbar

Observed pattern:

- light gray surface;
- hamburger near the Sidebar edge;
- logout and fullscreen controls at the opposite side;
- minimal decoration;
- no large SaaS-style account card.

Daromarket target:

- right side: menu/collapse control;
- left side: fullscreen, account/session control, logout;
- optional environment badge only when operationally useful;
- no duplicated page title inside Topbar; page title belongs in content header.

## 3. Page Header Pattern

Each page starts with:

- title aligned to the right;
- optional breadcrumb above/adjacent;
- optional primary CTA below or beside the title;
- substantial but controlled whitespace before the first operational block.

Primary CTA:

- visually dominant;
- single clear action per page where possible;
- examples: Create Brand, Create Collection, Add Banner.

Avoid dashboard-style hero cards on ordinary CRUD/operations pages.

## 4. List Page Pattern

Canonical structure:

1. Page title
2. Search/filter area
3. Primary create action
4. Data table/list
5. Pagination when required

### Search

Reference shows two useful variants:

- full-width search bar for entity lists such as Brands;
- compact filter row for narrower lookups such as Banner name.

Daromarket rule:

- default to full-width search for Product/Brand/Category/Collection lists;
- add structured filters inline or in a collapsible advanced-filter area;
- search icon is embedded or visually attached to the input;
- filters must not be hidden in a modal unless the page becomes too dense.

## 5. Data Table Pattern

Reference characteristics:

- high-density rows;
- minimal card chrome;
- strong column alignment;
- subtle horizontal/vertical separators;
- status badge;
- action column;
- media thumbnails inline where useful;
- timestamps and IDs exposed for operational work.

Daromarket base table columns should follow domain needs, but presentation should use this model.

### Table behavior

- sticky header for long tables;
- horizontal scroll on narrow screens;
- row hover;
- compact row height;
- empty state inside the table surface;
- server-side pagination for large datasets;
- sorting only on supported authoritative fields;
- filters remain visible after navigation/back;
- action controls must have accessible labels/tooltips.

### Actions

Reference uses explicit Edit/Delete buttons or icons.

Daromarket:

- Edit/View is always visible.
- Archive/Disable is preferred over Delete when referential history matters.
- Destructive Delete uses a distinct danger style and confirmation.
- Permanent Delete only where domain policy permits it.

## 6. Status Presentation

Reference:

- compact green Active pills;
- gray inactive state;
- toggles in editors/builders.

Daromarket status vocabulary remains domain-specific:

- Active
- Draft
- Published
- Unpublished
- Archived
- Disabled
- Restricted
- Out of Stock

Rules:

- badges are compact, not oversized rounded pills;
- green = active/success;
- amber = draft/pending;
- gray = disabled/archived;
- red = failure/restricted/destructive;
- toggles only for binary operational states;
- lifecycle state changes use explicit actions where audit/reason is required.

## 7. Brand Management

Reference observations:

- Brand list uses a prominent full-width search field.
- Create Brand is a clear primary CTA.
- List rows expose ID, name, updated date, editor metadata, status and actions.
- Edit/Delete actions are directly reachable from the row.

Daromarket Brand List target:

Columns:

- ID
- Brand Name
- Slug
- Logo
- Status
- Product Count
- Updated At
- Updated By
- Actions

Create/Edit Brand page:

- Name
- Slug
- Logo
- Brand-page Description
- Status
- SEO metadata where supported
- Archive/Disable
- Guarded permanent Delete

## 8. Banner Management

Reference list page:

- simple title;
- Banner-name filter;
- table with Banner ID, name, image, creation date, status, ratio/type and actions;
- image thumbnail directly in the row;
- explicit Edit and Delete.

Reference Mega Banner page:

- row/card hybrid rather than a standard table;
- sequence number;
- title;
- active badge;
- creation time;
- active date range;
- image preview;
- Edit / Disable / Delete actions.

Daromarket Banner Management should therefore support two presentation modes:

- normal Banner list -> Data Table;
- homepage/placement sequence -> ordered row cards with preview and lifecycle controls.

Recommended Banner fields:

- Admin Name
- Display Title
- Image
- Alt Text
- Target Path
- Placement/Type
- Optional schedule: active_from / active_until
- Status
- Created/Updated audit metadata

## 9. Homepage Template Builder

This is a Builder, not a CRUD table.

Observed pattern:

- Add New Section area at top;
- section-type selector;
- optional/required section title;
- explicit + button;
- Update Template action;
- Reset action;
- ordered section rows/cards;
- sequence number displayed strongly;
- section type displayed as a pill/token;
- section ID visible;
- enable/disable toggle;
- per-section Delete;
- per-section Edit when the section owns nested data.

Daromarket implementation target:

### Add Section

Fields:

- Section Type
- Section Title
- Add button

Supported Section Types:

- Mega Banner
- Banner
- Banner List
- Product Collection
- Landing Row
- Category Row
- Brand Row

### Existing Section Row

Display:

- order number;
- title;
- section type;
- internal ID;
- enabled status;
- resource summary;
- edit;
- duplicate (recommended addition);
- move up/down or drag handle;
- delete.

### Ordering

Preferred V1:

- drag-and-drop reorder on desktop;
- move up/down remains available for accessibility and keyboard operation.

### Publish model

- Save Draft
- Publish
- Restore/Reset Draft
- publication validates referenced resources
- published revision remains immutable

## 10. Product Collection List

Observed reference:

- page title;
- Create Product Collection CTA;
- collapsible list block;
- Collection-name search;
- table exposes ID, name, last update, editor, vendor/product counts, filter types, status and actions.

Daromarket list columns:

- ID
- Admin Name
- Storefront Display Name
- Status
- Source Summary
- Product Count
- Sort
- Discount Range
- Updated At
- Updated By
- Actions

Primary actions:

- View/Edit
- Activate/Archive
- Duplicate (recommended)
- Delete only if domain policy allows

## 11. Product Collection Editor

Reference form is section-based and operationally dense.

Observed patterns:

- breadcrumb;
- white editor surface;
- title and core metadata at top;
- status toggles;
- tab-like source selection;
- search + add action;
- separate Sort area;
- Category area;
- Subcategory area;
- CSV upload;
- Discount Range.

Daromarket editor sections:

### A. General

- Admin Name — required
- Storefront Display Name — optional
- Status
- optional Max Items

### B. Product Sources

Four source modes can coexist:

1. Manual product search/add
2. CSV import
3. Brand selection
4. Category/Subcategory selection

Semantics:

- manual Products + Brands + Categories are UNIONed;
- if no Product/Brand/Category source is selected, base set is ALL published products;
- discount filter is applied after source resolution;
- sort is applied last.

### C. Manual Products

- search input;
- + Add;
- selected-product list;
- remove;
- reorder when manual ordering is active.

### D. CSV Import

- file picker;
- preview/validation before commit;
- invalid rows reported explicitly;
- duplicate IDs deduplicated;
- V1 accepts Product ID;
- later: SKU/barcode/slug resolver only after explicit contract.

### E. Brand

- searchable Brand selector;
- multiple Brands allowed;
- selected Brand chips/list.

### F. Category/Subcategory

- Category search;
- Subcategory search;
- Include Descendants toggle;
- selected category hierarchy visible.

### G. Discount Range

- Min %
- Max %
- validation: 0..100 and min <= max

### H. Sort

Supported now:

- Manual
- Newest
- Price Asc
- Price Desc
- Discount Desc
- Name Asc

Do not add Best Selling, Recommended or Personalized before authoritative behavioral/order data exists.

## 12. Form Design Rules

Reference forms are flat and sectioned rather than nested-card-heavy.

Daromarket:

- white content surfaces;
- border radius small: ~3-6px;
- clear section headings;
- 40-44px controls;
- labels above inputs;
- two-column grid only when fields are semantically paired;
- one-column on mobile;
- helper/validation text close to the field;
- sticky Save/Publish bar for long editors;
- no excessive shadows.

## 13. Visual Tokens

These are directional tokens derived from the screenshots, not exact copied brand values.

### Layout

- Sidebar: 296px target
- Topbar: 76px target
- Content padding: 24-32px desktop
- Form control height: 40-44px
- Table row target: 56-68px depending on content
- Small radius: 4px
- Medium radius: 6px

### Surfaces

- App canvas: very light cool gray
- Main surfaces: white
- Sidebar: deep navy/charcoal
- Active sidebar row: slightly lighter navy
- Borders: light neutral gray
- Text: dark neutral
- Muted text: medium gray

### Daromarket semantic colors

Use Daromarket design tokens, not Snapp brand colors.

- Primary: Daromarket primary token
- Success: green
- Warning: amber
- Danger: red
- Info: indigo/blue
- Disabled: gray

## 14. Interaction Model

- Search submits on Enter and supports explicit search affordance.
- Create opens dedicated page where complexity warrants it.
- Edit uses dedicated route for Product/Brand/Collection and complex resources.
- Simple status changes may occur inline only when safe.
- Destructive actions always confirm.
- Long-running actions expose busy state and prevent duplicate submissions.
- Successful mutations show concise feedback.
- Validation errors are field-level when possible.
- Server conflicts preserve user input and explain refresh/retry.

## 15. Responsive Behavior

Desktop is operationally primary but responsive behavior is mandatory.

Desktop:
- fixed right Sidebar;
- wide tables;
- full operational density.

Tablet:
- Sidebar collapses/off-canvas;
- filters wrap;
- tables remain horizontally scrollable.

Mobile:
- off-canvas Sidebar from right;
- single-column forms;
- sticky primary actions;
- list/table may switch to compact rows only where a table becomes unusable;
- no functionality removed.

## 16. Accessibility

- logical heading hierarchy;
- keyboard-operable accordions/toggles;
- visible focus;
- icon-only actions require aria-label/title;
- status is not communicated by color alone;
- destructive confirmations are explicit;
- drag/reorder has keyboard alternatives;
- table header associations preserved.

## 17. Implementation Priority

P0:
- Admin Shell alignment
- Sidebar/right placement
- independent top-level Homepage/Collection/Banner/Landing navigation
- shared list/search/table/form patterns

P1:
- Brand List/Create/Edit
- Banner List/Create/Edit
- Product Collection List/Create/Edit
- Homepage Template Builder

P2:
- Category UX
- Product List/Product Detail V2
- Analytics Dashboard
- Marketing Dashboard

P3:
- Orders/Customers/Payments after Commerce domains activate

## Acceptance Criteria

- Sidebar remains physically on the right at desktop widths.
- Homepage, Product Collections, Banners and Landings are independent top-level navigation destinations.
- Brand/Collection/Banner lists use the shared ListPage pattern.
- Complex editors use dedicated routes.
- Homepage Template supports ordered section composition with Draft/Publish.
- Product Collection supports manual/CSV/Brand/Category sources and all-published fallback.
- No fake analytics or commerce metrics are displayed.
- Admin remains usable at 1366px wide without content overlap.
- Tablet/mobile Sidebar opens from the right.
- Lint, typecheck, production build and relevant UI/E2E tests pass.
