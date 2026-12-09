---
version: 1
slug: "src-routes-student-student-page-svelte"
primary_target: "src/routes/(student)/student/+page.svelte"
related_targets: []
---

Scope: student dashboard route (/student). Mode: Operate. Audience: LCC student doing a daily morning check, mostly on a phone between classes. Task: confirm the single next action, see hours left against target, and reach the weekly report work. Constraints: presentation only; no logic, data, action, or URL changes; light and dark themes; WCAG AA; Refactoring UI hierarchy rules still govern (0201/0208/0507/0805). User flaws this must answer: empty stretched tiles, bland equal tiles, weak progress story, dated notices tile.

## Direction contract

THESIS: Reject the equal-stat-tile dashboard. The balance is the page: hours remaining presented like a wallet balance the student checks first every morning.
OWN-WORLD: Pale blue-grey ground, white cards, electric wallet blue (#0b3d91 deep, #2f7bff accent) for balance and the one primary action, green reserved only for recorded hours. Oversized tabular numerals carry identity; everything else stays quiet.
STORY: The student understands hours left in one glance, believes signed weeks are credited as recorded, and acts through one obvious quick action.
FIRST VIEWPORT: Standard student shell. Balance hero left two-thirds: eyebrow, poster numeral "350 h left", recorded/target line, thick progress bar with remaining at right. Placement card right. Quick-action row under the hero (Open weekly reports solid primary, Upload signed WAR and Initial folder outline). Recent weeks as transaction rows with right-aligned status. Notices as one quiet inbox row. Mobile stacks balance, quick actions, weeks, placement, notices.
FORM: Wallet Home, candidate 1 of 7 grounded directions (the pick); seed:b5eccfd670a94f58
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
