# Critique loop and delegation brief

## Critique loop

Run the loop on evidence from the rendered screen. Name the symptom and state the expected behaviour in one sentence. In implementation mode, apply the smallest correction in the owning file and repeat the same check. In review-only mode, stop at the prioritized finding and its precise fix, and record the missing fresh pass as a gap.

| Symptom | Correction | Retest |
|---|---|---|
| Equal cards compete across the top and the next action stays unclear | Promote one next action region with the strongest cue and demote supporting facts to quiet rows | A reviewer names the primary action within five seconds of viewing the screen |
| Every row carries a badge and status stops guiding decisions | Keep badges on rows where status changes the next step and render the remaining states as plain text labels | Badged rows match the rows whose next step differs |
| Colour alone carries status or selection | Add a text label and a shape or icon cue from the existing pattern | A greyscale screenshot still communicates every state |
| A manual table sort surprises the user with partial ordering | Confirm the `manual` prop at the call site and keep the page scope note visible once sorted | Sorting changes order on the current page only and the note reads on screen |
| Footer count misreads as an eligible total | State the scope beside the bulk submit. The footer numerator counts selected eligible rows in the current `rows` value. The denominator is the filtered count in local mode and the current page row count in manual mode. Tighten the `selectable` predicate where eligibility itself is wrong | Numerator, denominator and helper text each match the keys the server action receives |
| A pinned column scrolls away and reads as broken | Treat pinning as display order only. Keep identity and action columns findable through declaration order and `fixed`. Make no sticky promise in copy or review claims | The pinned column renders at the start or end and the report states the order-only behaviour |
| Long names truncate the sole identifier | Wrap names inside the identity cell or stack the identifier under the name | The full identifier reads at 390 pixels without horizontal page scrolling |
| A dialog error closes the editor and loses entered values | Keep the dialog open on failure, show the server alert inside the dialog and preserve field values | A failed save reopens on the same entity with values intact |
| Focus lands on the page body after a dialog closes | Restore focus to the trigger control using the courses screen pattern | Keyboard focus returns to the row action after close |
| The page scrolls sideways on mobile | Let the table region scroll internally and wrap header actions under the title | The 390 pixel screenshot frames the full layout with no sideways page scroll |
| Animation delays column changes under reduced motion | Honour the reduced motion media query and settle state instantly | Reduced motion emulation shows instant column settling |
| Decorative gradients and icon clusters outdraw the primary action | Set solid card surfaces on the quiet canvas and reserve icons for nav, queues and row actions with meaning | The primary action carries the strongest visual weight in the screenshot |

Log each symptom with the route, width and colour mode from the failing screenshot. Close the loop only with a fresh pass from the same setup. A review-only finding closes on evidence plus a precise fix, with the fresh pass listed as a gap.

## Delegation brief pattern

Use this brief pattern when the user already authorized delegation for a scoped piece of UI work. The brief sharpens the assignment and returns evidence. Participation in delegation stays optional for the receiving agent.

Write the brief with six named parts.

- Scope names the route files and components in bounds and the files out of bounds.
- Layout names the regions in scan order, the strongest cue per region, the primary action and the disclosure points.
- States lists the populated, empty, error, unauthorized, long value and large list conditions the change can reach, scoped to the affected branches.
- Forbidden changes lists server contracts, tokens, permission gates, neighbouring routes and data mutations to leave untouched.
- Observable validation lists `bun run check` scoped to the brief, the browser passes at the widths and modes in scope, and the keyboard, dialog and reduced motion passes where the change touches those behaviours.
- Return evidence lists changed files, check output, screenshots for the states exercised and unresolved risks with coverage gaps named.

Fill the brief from the workflow in `SKILL.md`. Cite real paths for components such as `#lib/components/app/flexible-table.svelte` and real tokens from `apps/web/src/app.css`. A brief with invented paths fails review before work starts.

## Completion checks

- Every symptom row applied to the screen has a correction and a fresh pass result in implementation mode, or evidence, prioritized consequence and a precise fix in review-only mode.
- The brief, where delegation applies, names scope, layout, states, forbidden changes, observable validation and return evidence with real paths.
- Requirements from `SKILL.md` govern the work and conventions bend only with a stated density or content reason recorded in the report.
