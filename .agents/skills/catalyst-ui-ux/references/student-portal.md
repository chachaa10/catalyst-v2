# Student portal design

Use the professional job-site style of Explore internships across the student journey. A student should recognize the company or task, see the facts that affect a decision and know what to do next without opening several screens.

## Start with the benchmark

From the repository root, inspect `apps/web/src/lib/features/student-preview/`. Use `preview.svelte` for shell and navigation, `job-board.svelte` for search and selection, `job-detail.svelte` for hierarchy and actions, and `employer-mark.svelte` for logo sizing. The development catalog entry is `/design-system?student=1#new/explore`. Follow the parent skill's browser rules.

Use `docs/plans/student-portal.md` for approved journeys and `docs/plans/student-portal-wbs.md` for stage examples. Check actual routes, contracts and permissions before designing. Keep sample companies, dates, match reasons, scenario controls and simulated actions confined to the prototype. Do not infer real eligibility from a visual state.

## Shared visual decisions

- Design desktop first. At 1440 px use the existing 248 px sidebar, 64 px header and centered content up to 1120 px with 32 px gutters. Keep one page heading. Avoid adding a second inset wrapper inside the shell.
- Use the Catalyst theme, IBM Plex Sans, IBM Plex Mono for hours and identifiers, Hugeicons and shadcn-svelte parts. Start with a 26 px semibold page heading, 24 px detail title, 17–18 px item titles, 14 px body and 12–13 px metadata. Keep decision-critical facts readable in both themes.
- Use white or theme card surfaces, thin borders, 12 px corners, 16 px list padding, 24 px detail padding and 16–24 px between regions. Use spacing and dividers within a surface. Avoid nested panels and rows of decorative summary cards.
- Reserve solid blue fills for primary actions. Keep secondary actions outlined or quiet. Name the outcome on the button.
- Use a 44 px company mark in lists and 54 px in details. Use a stable initials fallback for missing logos. Show verification only when backed by data. Keep title, company, city and onsite arrangement together. Give bookmarks their own focus target and space for long titles.
- Put the main action close to the title and decision facts. Keep it reachable while scrolling. Give blocked or pending students a reason, the responsible person and the next available step. Distinguish missing information from zero, unpaid or denied.

## Contrast and selection

Make the current choice easy to find after looking away. Keep the primary action visually strongest. Use the same cues across student pages.

- Use foreground text for titles, field labels, entered values, deadlines, amounts and status. Reserve muted text for supporting context. Keep unselected options readable at full opacity. Use a visible neutral border between similar surfaces.
- For selected cards, use a 1 px accent border and a faint tint. Start with `bg-primary/5` in light mode. For dense rows and sidebar links, use a 2–3 px inset leading bar with a faint tint. Keep dimensions stable. Avoid combining a heavy outline, shadow and saturated fill.
- For active tabs, use a 2 px accent underline and semibold foreground label. For selected filters and multi-select options, use a checkmark and a light tinted background. Keep selection visible when the pointer leaves.
- Use neutral hover feedback. Preserve the selected cue on hover. Give keyboard focus its own visible outer ring with an offset. Use the appropriate accessible state for each control, such as `aria-current`, `aria-selected` or `aria-pressed`.
- Check both themes against the rendered background. Target at least 4.5:1 contrast for ordinary text and 3:1 for large text and essential control or state indicators. The subtle tint is supplementary. The line, checkmark or other identifying cue must remain clear on its own. Adjust theme tokens before increasing the fill intensity.

## Choose the layout by task

| Student surface | First view and interaction |
| --- | --- |
| Home | Lead with the current stage and next action. Give new students equal internal and external paths. For active students show approved, pending and remaining hours, then today's work and deadlines. Preserve credited hours on hold. |
| Explore internships, Saved and company profiles | Use full-width role or skill search and location search, then tabs, filters and sort. At desktop use a 40/60 results and detail split with a 20 px gap. Show allowance classification, target slots, effective closing date and skills on listings. Lead detail with company, role, Apply and Save. Explain matches with actual profile facts. Saved reopens the exact role. |
| My applications and offers | Use a scannable status list and selected timeline. Show the next actor, response deadline and document state. Review the effect on competing applications before confirmation. |
| External internship | Use a focused step form with progress, company identity, document requirements and a final review. After submission show review status and outstanding corrections. |
| My placement | Anchor the page on company, role, supervisor, schedule and official start. Separate clearance from permission to log attendance. Explain holds discreetly. |
| Requirements | Group by stage. Pair the checklist with file detail, reviewer feedback and one correction action. Keep approved files visible when another file is returned. |
| Daily journal, Time records and Weekly reports | Lead with the date or week. Use an editor for writing, aligned rows for time and a review step for submission. Show breaks, totals, pending credit and locked periods where applicable. Keep private journal content separate from shared reports. |
| OJT records | Put verified totals and decision dates above drill-down history. Separate the school summary, certificate and signed files. |
| Forms and templates, Announcements | Use a searchable resource list or dated feed with a readable detail view. Show version, audience, deadline and file action when available. |
| Help and requests, Inbox, Notifications | Use subject, sender, time and next action. Pair threads with a reading pane where useful. Deep-link notices to the affected record. |
| Profile and account | Group identity, program, skills and preferences into readable sections. Show missing application prerequisites next to the field that resolves them. |

For deeper routes inherit the nearest surface's hierarchy. Use a single reading column for forms and confirmations. Add search, tabs or a split view only when they help students compare or return to items.

## Review before handoff

1. Compare the requested screen beside Explore at desktop size. Check heading alignment, density, company identity, action prominence and readability. A student should see the decision before scrolling through supporting text.
2. For selectable lists preserve query, filters, sort and list position. Reset detail scroll on selection. When results disappear, remove stale detail and show one reset action. Verify keyboard selection, independent bookmarks and focus on return. Select an item, hover a neighbor and move keyboard focus to a third item. Confirm the selected item remains obvious in both themes and in grayscale.
3. Check relevant stages from new, offer, external review, returned, cleared, active, hold and completed. Check loading, empty, failed and restricted states where the data path supports them. Never fabricate a deadline, score or approval.
4. After desktop review, check 390 px and 320 px. Stack search fields and wrap controls before labels collide. Open one detail at a time with Back to results. Keep long names, actions and errors readable without horizontal page scrolling.
5. For delegated work, the design owner specifies hierarchy, copy, component choices, interaction states and acceptance checks. Give implementation workers explicit files and shared contracts. Resolve missing design decisions centrally.
