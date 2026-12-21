# Responsive, accessibility and motion QA

## Browser setup

Drive checks with the `bunx playwright-cli` tooling named in `AGENTS.md`. Sign in with seed accounts from `docs/agents/dev-login.md` where a screen needs a role.

Run the dev server through the repository commands in `AGENTS.md`. The catalog route at `/design-system` serves the dev server only. Production builds return 404 for the catalog.

Keep QA read only unless the user asked for a mutation. Cancel dialogs, submit GET filters and traverse links for read only evidence. Mutating checks need a dev account and a reversible target.

Match QA depth to the mode in `SKILL.md`. A review-only audit uses the browser only where the user asked or evidence already exists, and reports each unrun pass as a gap. An implementation pass covers the widths, modes and states the change touches. A minor edit does not need every route state.

## Widths and zoom

Inspect affected screens at 390 pixels and 1440 pixels wide. Test both widths in light mode and dark mode where the change touches layout or theme. A minor edit needs the affected width and mode only. Name the untested width or mode as a gap in the report.

Repeat the 390 pixel pass at 200 percent browser zoom where the change touches layout or text sizing. Text reflows into a single column, controls stay reachable and no content clips behind sticky regions.

Dialogs cap height with internal scrolling on small screens. The courses dialog uses a maximum height tied to the viewport with vertical overflow scrolling. Confirm the full dialog content scrolls into reach at 390 pixels.

Header actions wrap under the title on narrow screens through the flex wrap pattern in `PageHeader`. Confirm primary actions remain visible without horizontal scrolling.

## Contrast

Measure text contrast against a target of 4.5 to 1 for normal text. Measure large text and interface component boundaries against a target of 3 to 1.

Check token pairs in `apps/web/src/app.css` in both modes. State, role, program, stage and scope tokens each define a soft fill and an ink value for light mode and a matching pair for dark mode.

Treat colour as a redundant channel. Status badges carry text, queue cells carry counts and labels, and setup rows pair icons with a status word. A screen that passes in greyscale reading order passes the colour independence check.

## Keyboard

Tab through the full screen in visual order. Operate table column menus, select controls, checkboxes and pagination links by keyboard.

Open each dialog by keyboard, confirm the first focus lands inside the dialog, press Escape and confirm focus returns to the trigger. The courses screen restores focus to the row edit button after close and serves as the reference pattern.

Reorder table columns from the keyboard where headers are movable. The shared table accepts arrow key moves on reorderable headers and announces the capability in the header label.

Confirm the primary action activates with Enter and Space where the control semantics require activation.

## Pointer feedback and touch targets

Hover changed controls with a pointer device where one is available and judge the cursor against the control role.

- Enabled clickable targets show `pointer`. Cover links, buttons, row actions and checkboxes.
- Disabled controls sit outside the pointer expectation. A disabled control shows no pointer. Read-only fields also sit outside the pointer expectation. Editable text fields show `text`.
- Drag handles show `grab` at rest and `grabbing` during a drag. Reorderable FlexibleTable headers carry the grab cursor and turn to grabbing while dragged. A header that cannot reorder shows no grab cursor.
- Menu content renders in a portal outside the table container. Open each menu under review, such as a column menu, the status facet menu or the View menu. Inspect the portalled content where it lands in the document body. Hover its items there and confirm hover feedback, keyboard focus and no clipping by the table frame. A check on the closed trigger proves nothing about the items inside.

Aim primary actions, bulk actions and standalone row actions at a comfortable 44 pixel target. Treat 44 pixels as a design aim rather than a blanket pass or fail rule. Dense repeated controls, such as table checkboxes and column menu buttons, can stay smaller where spacing prevents mis-taps and keyboard reach stays intact. Judge the sole path to a decision at a small width by mis-tap risk in practice.

## Motion and latency

Emulate reduced motion and repeat column drag, dialog open and progress animations. The shared table checks the reduced motion media query before the column flip animation and settles instantly under reduced motion. Interface primitives use `motion-safe` guards in admin screens.

Keep transitions short through the duration tokens in `apps/web/src/app.css`. Movement explains a state change and settles without delaying the next action.

Throttle the network in the browser tooling and submit a representative form. Confirm the pending label appears, the submit control disables and layout holds steady while the request runs. Watch for content jumps when the error alert appears and record any jump affecting form fields.

## State matrix

Cover the states the change can reach. Run the full state set where the change touches loading, empty, error or list handling, or where the user asked for that coverage. A minor edit needs its affected state only. Report each unrun state as a gap instead of claiming coverage.

When the full set applies, run each screen through realistic long values, an empty list, a failed read, an unauthorized visit and a large list.

- Long values use full names, long program names and long email addresses from seed data or a local fixture. Confirm wrapping or truncation keeps the sole identifier readable somewhere on the row.
- Empty states render through `FeedbackState` with a next step where one exists.
- Failed reads render an error alert with a retry link to the same screen.
- Unauthorized visits follow the server guard outcome from `apps/web/src/lib/server/role-guard.ts`, landing on the login route or a 403 response.
- Large lists exercise manual server paging through the pager and local paging in detail tables. Confirm page size choices and the page count agree with the loader total.

## Clipping sweep

Screenshot each exercised state at the widths in scope. Scan for clipped text, overlapping badges, cut off dialog footers, table headers hidden behind sticky bars and controls under the viewport edge.

Confirm numbers stay on one line through tabular figures where counts compare down a column. Confirm long identifiers wrap inside cells in place of overflowing the row.

## Evidence

Record the route, role account used, width, colour mode, states exercised and keyboard path results. Attach a screenshot for each state actually exercised. Name each unexercised width, mode or state as a gap.

Report failures as symptom plus expected behaviour plus the smallest screenshot proving the gap. In implementation mode, pair each failure with the correction applied and a fresh screenshot. In review-only mode, pair each failure with its precise proposed fix and leave the fresh screenshot pass unclaimed.
