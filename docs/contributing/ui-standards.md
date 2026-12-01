# UI standards

Read this before any template, component or styling change. It holds the detail behind the **UI & Styling** rules in [AGENTS.md](../../AGENTS.md), and every rule here is mandatory.

## Standard building blocks (mandatory — never hand-roll a bespoke version)

Do not invent custom panels, headings, file inputs or layout wrappers. Every screen must be built from the components/patterns already used in hundreds of places. Before styling anything, copy the markup from a nearby admin screen. In particular:

| Need | Use this — the house standard | Never do this |
|------|-------------------------------|---------------|
| A titled framed section | `<div class="thumbnail-heading-frame"><div class="thumbnail-heading">Title</div>…</div>` (153+ uses; classes in `assets/styles/frames.sass`). Use `thumbnail-heading-frame-compact` for a tighter frame | A custom `.panel`/`.card` with bespoke `border`/`background`/`padding` and an `<h2>` title |
| A file upload | `ng2-file-upload`: `FileUploader` (with `itemAlias` matching the multer field, `autoUpload: true`, `authToken: 'Bearer ' + authService.authToken()`), a hidden `<input ng2FileSelect [uploader]="fileUploader">` triggered by a filled themed button, plus an `ng2FileDrop` drop-zone. Copy from `member-bulk-load.component.ts` (Insight Hub Import). The file is read/uploaded the moment it is chosen — no separate "read"/"upload" click | A raw `<input type="file">` and a separate submit button |
| Destructive/admin data actions (clear-down, delete) | Provide a **UI control** the user runs themselves, with an `alert-warning` confirm step. Never run a clear-down/delete from a script or DB shell on the user's behalf | Doing the deletion yourself, or shipping a backend endpoint with no button to reach it |
| A multi-step / sequential flow (import, setup wizard) | PrimeNG `p-stepper` (`StepperModule`) with a `{key,label}[]` step list, `canAccessStep`/`goToStep` gating and `stepper-nav` Back/Next buttons; shared styles live in `assets/styles/stepper.sass` (already global). Copy from `walk-import.ts` or `volunteer-import-view.ts` | Stacking independent panels the user can click in any order, or a bespoke stepper |
| Page shell, tabs, tables, buttons, dates | `<app-page>`, `tabset.custom-tabset`, `app-sortable-table`, the `buttons.sass` filled classes, the date enums below | Bootstrap defaults or bespoke equivalents |
| A button with extra actions | `app-button-dropdown`. The menu hangs from the trailing edge of the button by default. Do not pass `menuEnd` / `placement` / `container` to "fix" alignment, and do not put `dropdownToggle` on the page. New `dropdownToggle` outside the shared dropdown components fails lint (`ngx/no-hand-rolled-dropdown`) | ngx-bootstrap `dropdown` / `dropdownToggle` in the page, or a per-screen placement hack |
| A list of Brevo senders | `app-mail-senders-list` (`mail-senders-list.ts`). Embed it. Add an input if the screen needs a subset of chrome | A second senders table, even one built on `app-sortable-table` |

**Rule of thumb:** if you are writing new CSS for a border, a heading bar, or a file picker, stop — a standard component already exists. Match the surrounding screens.

## Standard building blocks carry their full behaviour (mandatory)

Reaching for an established project component or visual style means inheriting **everything users already expect of it**, not just its appearance. Shipping the look without the behaviour is a defect, not a smaller first step. Do not wait to be asked for any of the following.

**Tables.** Use `app-sortable-table` (`modules/common/sortable-table/`) for **every** list of records — including small embedded panels, admin lists, and tables with only a handful of rows. Do not reach for `ngx-data-table`, a hand-rolled `<table>`, or a Bootstrap table. A raw `<table>` is only acceptable for a layout that is not a list of records (for example a two-column settings form). When you touch an existing hand-rolled data table, convert it to `app-sortable-table` rather than adding columns to the old markup.

If the feature already has a list component, that component **is** the table. Embed it. Do not stand up a new `app-sortable-table` of the same records (the Committee Settings senders list was this defect: `app-mail-senders-list` already existed). Rule 10 is how you render a table that does not yet exist, and how you convert a hand-rolled one you are already touching. It is not permission to clone a feature list.

Every table inherits:

- **Sortable column headings** on every column holding a sortable value — set `sortKey` on the `SortableTableColumn`. A column with no `sortKey` should be a deliberate decision (an actions or checkbox column), not an oversight
- **Sort state reflected in the URL** via `StoredValue` query params, so a sorted view can be bookmarked and sent to somebody. Subscribe to `sortChange` and write the params; read them back on init to restore the sort
- **A sensible default sort** through `defaultSortKey` / `defaultSortDirection` — never rely on the order the API happened to return
- **An empty message** through `emptyMessage`, never a bare empty table
- Row expansion, grouping and row selection through the existing directives (`appSortableTableCell`, `appSortableTableExpandedRow`, `appSortableTableGroupHeader`) rather than a parallel implementation

**Date ranges.** Use `app-date-range-slider` for a from/to range, and `app-date-picker` for a single date. Native `<input type="date">` is banned and ESLint-enforced (`ngx/no-native-date-input`). Two date pickers side by side is not a date range — use the slider.

- **A date range needs a preset control, and exactly one of them.** The slider has one built in via `showPresets`, drawing on `DATE_RANGE_SLIDER_PRESETS` in `date.model.ts`. Before enabling it, **check what the screen already has** — most existing screens solved this their own way (a `Quick range:` select, an `app-section-toggle` of `presetLabels`, a `date-range-preset` query param, or the toggle group inside `app-date-range-selector`). Turning the built-in one on next to an existing control gives the user two dropdowns doing the same job. `showPresets` therefore defaults to **off**: switch it on for a new date range that has no preset control of its own, and never rebuild a preset list in a page when the component can provide it
- Selecting a preset must **rescale the slider** to the chosen range, not merely move the handles within the previous scale. Both `app-date-range-slider` and the toggle group in `app-date-range-selector` do this
- Never add a bare boolean attribute to a component input without `coerceBooleanProperty` on the setter — `showPresets` as an attribute passes the empty string, which is falsy, and the feature silently does not appear

**Filters and view state generally.** Anything a user chooses that changes what they are looking at — sort, date range, status filter, selected tab — belongs in the URL as a `StoredValue` query param with a kebab-case key and value. See Critical Rule 8.

**Buttons.** Icon-only actions use the existing `btn-icon` class (32×32, no padding) with an `ngx-bootstrap` `tooltip` carrying the label. Do not put text on a toolbar or table-row button where an icon and tooltip will do, and do not hand-roll padding overrides to shrink a button — `--btn-min-height` in `tokens.sass` sets the floor and `btn-icon` is the way under it.

**Checkboxes and radios** are styled globally in `checkboxes.sass` / `radios.sass` and work on bare `<input type="checkbox">` as well as `.form-check-input`. Do not restyle them per page.

## Date and time formatting (mandatory)

Never invent date format strings such as `"yyyy-MM-dd HH:mm"`, `"dd/MM/yyyy"`, or `"yyyyMMdd-HHmm"`. Always use a member of the enums in `projects/ngx-ramblers/src/app/models/date-format.model.ts`:

| Enum | Use for |
|------|---------|
| `UIDateFormat` | App UI, admin copy, filenames, logs, API display strings, server-generated documents |
| `RamblersWalksManagerDateFormat` | Walks Manager CSV/API interchange only |
| `RamblersInsightHubDateFormat` | Insight Hub / Salesforce date fields only |
| `BsDatepickerFormat` | Bootstrap datepicker input masks only |

**How to format:**

- **Frontend:** `DateUtilsService` helpers (`displayDate`, `displayDateAndTime`, `displayDateAbbreviatedTime`, …) or `asString(value, inputFormat, UIDateFormat.…)` / pipes such as `displayDateAndTime`
- **Backend:** `formatDateTime(dateTime, UIDateFormat.…)` from `server/lib/shared/dates.ts`, or `dateTime.toFormat(UIDateFormat.…)`
- **Default human-readable date+time:** `UIDateFormat.DISPLAY_DATE_AND_TIME` (e.g. `Thursday, 8 August 2026, 1:11:00 pm`)
- **Default file stamp:** `UIDateFormat.FILE_TIMESTAMP_COMPACT`
- Zone is **Europe/London** via `dateTimeNow()` / `DateUtilsService` — do not hand-roll `toUTC().toFormat("yyyy-MM-dd …")` for user-visible strings

## Buttons (mandatory — 100% Ramblers theme)

Every button is **filled** with a Ramblers palette colour. Never Bootstrap default blue. Never outline/ghost buttons for ordinary actions. Classes live in `projects/ngx-ramblers/src/app/assets/styles/buttons.sass`.

| Role | Class | Appearance |
|------|--------|------------|
| **Default** — normal actions and main CTAs | `btn btn-primary` | Filled sunrise yellow, black text |
| Not the default — secondary, cancel, refresh, peers next to a primary | `btn btn-quiet` | Filled grey; hover and active go sunrise |
| Destructive confirm | `btn btn-danger` | Only when the project styles it (verify in `buttons.sass`) |
| Success confirm | `btn btn-success` | Mintcake filled (already themed) |

**Default is `btn-primary`.** Use `btn-quiet` only when the control is deliberately not the default action (e.g. Cancel next to Save, Refresh next to Download, extra peers in a button row). Do not make every button quiet by habit.

**Banned (do not introduce in new or touched templates):**

- `btn-outline-primary`, `btn-outline-secondary`, `btn-outline-dark`, `btn-outline-light`, and any other `btn-outline-*` except rare existing CMS patterns already in the codebase
- Raw Bootstrap primary blue (`#0d6efd` or any control that renders blue)
- `btn-info` as a colour choice (it is remapped to sunrise, but prefer `btn-primary` so intent is clear)
- `btn-sunset` / `btn-outline-sunset` unless the user asks for sunset by name
- Transparent / outline / hover-only buttons for toolbars, download rows, filters, or admin actions

**Rules of thumb:**

1. **Always filled** — solid background in the resting state, not a hollow outline that only fills on hover.
2. **Default = primary** — reach for `btn-primary` first; use `btn-quiet` only when the button is not the default action in that group.
3. **If it looks blue, the class is wrong** — fix to `btn-primary` (or `btn-quiet` if non-default) before shipping.
4. **Copy from a nearby admin screen** that already uses the correct filled classes rather than inventing Bootstrap class combinations.
5. **Every button has an icon.** Include a Font Awesome icon on text buttons as well as icon-only buttons; choose an icon that clearly communicates the action. Keep icon-only actions labelled with an accessible name and tooltip.
