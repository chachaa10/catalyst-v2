# Tables and dashboards

## FlexibleTable contract

Import the shared table from `#lib/components/app/flexible-table.svelte`. The component file lives at `apps/web/src/lib/components/app/flexible-table.svelte`.

Required props are `rows`, `columns`, `rowKey`, `cell` and `label`. Optional props are `manual`, `statusColumn`, `selectable`, `selectionName` and `locked`.

Each column object carries `id`, `label` and a `value` function returning sortable plain text. Optional column fields are `align`, `fixed`, `sortable` and `icon`. Keep `value` plain so filtering and sorting read stable text. Use the `cell` snippet for presentation such as links, badges and stacked identity blocks.

Give `rowKey` a stable entity id from the loader row. Keep the name or title column early in the column list so scanning finds it first. Mark identity and action columns with `fixed` to lock them against column changes. A `fixed` column cannot be hidden, pinned or reordered. It does not get pinned to the start or end by the flag alone. Declare a fixed action column last in the list when the row end is its intended place. `fixed` describes that lock. It does not describe sticky behaviour.

## Local mode

Local mode passes the full filtered row set to the component and leaves `manual` unset. The component owns the global filter, status facet menu, column menus, sorting, pagination and selection state. Page sizes offered to the user are 5, 10 and 20 rows.

Use local mode on detail screens with a bounded row set already loaded for the object. Section detail screens use local tables for courses and students under `apps/web/src/routes/(admin)/admin/sections/[id]/+page.svelte`.

Sorting scope in local mode covers every filtered row. Verify sorting by changing order and confirming rows move across page boundaries.

## Manual mode

Manual mode passes `manual` and feeds one server page through `rows`. The server owns search, status filtering, sorting parameters and page selection. Existing manual screens include students, companies, sections, terms, staff, holidays, audit, placements, verification, memberships, data requests, archive and section courses under `apps/web/src/routes/(admin)/admin/`.

The component labels a manual table with the text `current page` appended to the label and shows the note `Sort applies to this page` once a sort is active. Surfacing that scope in the interface prevents a false belief that page order describes the full set.

Manual mode hides the built in global filter controls. Pair manual tables with the shared filter bar and pager components under `apps/web/src/lib/admin/components/`. The pager at `apps/web/src/lib/admin/components/pager.svelte` builds page links from `basePath`, `search`, `status`, current `page` and `pageCount`.

Keep totals beside the table. The students screen prints a match count from the loader total and renders the pager outside the table component. List screens repeat the pattern of a count line, the table and the pager.

## Locked mode

Locked mode passes `locked` and holds the full set in fixed order. The component turns off sorting, filtering controls, pagination, column reordering, pinning and hiding. The permissions screen uses locked mode for the permission matrix at `apps/web/src/routes/(admin)/admin/permissions/+page.svelte`.

Use locked mode where row order carries meaning and where the user must compare every row on one surface. Give every cell an accessible name that states the fact, following the permissions screen pattern of naming the role, action and group for each checkbox.

## Selection

Pass `selectionName` to render a checkbox column and hidden form inputs carrying the selected row keys. Pass `selectable` to limit eligible rows. A row outside the predicate renders a disabled checkbox. State the eligibility rule in user words from facts visible on the row so the user can tell why a row has no selectable checkbox.

The header checkbox acts on eligible rows on the displayed page only. In local mode the displayed page comes from the paginated row model. In manual mode the displayed page is the current server page held in `rows`. The header shows an indeterminate state for a partial page.

The footer reads `{selectedIds.length} of {filteredCount} row(s) selected`. Read the two numbers separately. The numerator counts selected keys among eligible rows in the current `rows` value. Only those keys render as hidden inputs and reach the server action. In local mode that numerator can include selected rows on other local pages. In manual mode it covers eligible rows on the current server page only. The denominator is the filtered row count. In local mode it is the full set after global, status and column filters. In manual mode filtering sits on the server, so the denominator is the current page row count. It is not the eligible count and it is not the server total. Never describe the denominator as the eligible total. Write the scope beside the bulk action in plain words and match it to what the server action receives.

Place the bulk submit action directly below the table in the same form, next to its scope helper text and under the footer count. The students screen shows the pattern at `apps/web/src/routes/(admin)/admin/students/+page.svelte`. The submit sits under the table with the helper text beside it. The helper names the eligible subset in user words and the predicate limits selection to students without an account. Keep the count, the eligibility rule, the consequence and the submit together before the user commits. A bulk action placed only in the page header separates the submit from that evidence.

## Scannable rows

Lead each row with the human name. Stack a quiet identifier under the name where the identifier aids scanning, following the courses screen pattern of a strong name over a small uppercase code.

Align numeric columns to the right and render figures with tabular numbers. Existing cells use the `tabular-nums` class for counts, years and hours.

Carry status through `StatusBadge` under `apps/web/src/lib/admin/components/status-badge.svelte`. The badge renders a text label with a semantic tone drawn from the state tokens in `apps/web/src/app.css`. A program chip uses the matching program token pair for soft fill and ink together with the program code as text. Token pairs exist for light mode and dark mode in `apps/web/src/app.css`.

Keep one action per row where the row decision is single. Name row actions with the entity in the accessible label, following the pattern of an edit button labelled with the course name. Do not duplicate the same row action in two cells. A linked name and an edit button that open the same destination force the user to choose between identical paths. Pick one path. Use a linked name for a view decision and a labelled button for an edit decision. Keep the other cell as plain text. Keep two row actions only where each action does a different job, and label each with its verb and entity.

Treat 44 pixels as a comfortable target size for a primary action, a bulk action and a standalone row action. The courses screen uses `min-h-11` for its submit buttons. Treat 44 pixels as a design aim, not as a blanket pass or fail rule for every control in a dense table. The shared table renders smaller repeated controls by design, such as the size-6 column menu button and the size-4 row checkbox. Judge those controls by spacing to neighbouring targets, mis-tap risk and keyboard reach. Judge a coarse-pointer screen at a small width by whether the sole path to the row decision stays easy to hit. Report the context with the measurement.

## Overflow and small screens

The table container scrolls horizontally inside its bordered region at small widths. Page level horizontal scrolling signals a layout defect. Long names wrap inside the name cell on the courses screen through wrapping classes and width bounds.

Pinning changes display order only. The column menu offers Pin to start and Pin to end. Start-pinned columns render first, unpinned columns render in the middle and end-pinned columns render last. Body cells sort to match the header order. No cell uses sticky positioning while the table region scrolls. A pinned column scrolls away with the rest of the table. Never promise that a pinned column stays visible during horizontal scrolling. Keep identity and action columns findable by declaration order and by `fixed` instead. Confirm the pin order on screen at 390 pixels and report the scrolling behaviour as order-only.

## Dashboard composition

Lead a dashboard with the next decision. The admin home screen resolves one next action through `nextAdminAction` in `apps/web/src/lib/admin/home.ts` and renders that action in the banner region of `apps/web/src/routes/(admin)/admin/+page.svelte`.

Follow the next action with setup state. The admin home setup panel lists each check as a link row with a state icon, a label, a value and a status badge, plus a segmented progress bar with an accessible value text.

Close with work queues as compact linked cells carrying a count, a label and an icon. Failed notice rows render in a table only where rows exist. An empty queue states the clean condition in plain text.

Give each queue cell a distinct icon and a meaning tied tone from the state or role tokens. Keep counts free of invented trend decoration. Every count on a dashboard traces to a loader fact.

## Completion checks

- Local sorting reorders the full filtered set. Manual sorting reorders the current page only and the interface says so.
- The footer numerator matches selected eligible rows in the current `rows` value. Helper text beside the bulk submit states the same scope the server action receives, and never calls the filtered denominator the eligible total.
- A pinned column renders at the start or end by user action and scrolls with the table. No copy promises sticky visibility for pinned or `fixed` columns.
- Each row carries one action per decision with no duplicate path to the same destination. Primary, bulk and standalone row actions aim at 44 pixels with the dense-control context reported.
- Names, counts and statuses scan down the first screen without hunting.
- The page shows no horizontal scrolling at 390 pixels and the table region scrolls internally.
- Empty, error and no match states render through `FeedbackState` or the table empty row with a clear recovery path.
