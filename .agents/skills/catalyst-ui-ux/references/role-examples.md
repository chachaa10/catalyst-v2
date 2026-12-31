# Role examples and paired redesigns

## Reading the role map

Role navigation lives in `apps/web/src/lib/navigation/work-nav.ts`. The five roles are Admin, OJT Adviser, Company Auditor, Company Representative and Student.

Admin pages exist under `apps/web/src/routes/(admin)/admin/`. Confirm route files before treating a nav entry as a live screen. The role guard in `apps/web/src/lib/server/role-guard.ts` maps each role to a home route and enforces the actor role on the server.

Design each role screen around the decision that role owns in the navigation map.

- Admin owns school setup, people, companies, verification reassignment, announcements, archive, audit, System Health and settings. The primary decisions are configuring the school and clearing administrative queues.
- OJT Adviser owns assigned-program placements, weekly report review, cohorts, school forms, announcements and questions. The primary decision is reviewing student submissions for assigned programs.
- Company Auditor owns verification and evidence review queues. The primary decision is clearing verification and evidence requests.
- Company Representative owns the company record, internship postings, applications and interns. The primary decision is managing internship postings and applicant flow.
- Student owns open postings, applications, placement, requirements, weekly reports, journal and OJT records. The primary decision is progressing the personal placement folder.

## Pair A courses as one entity

Watch for a symptom where one course identity appears twice on a screen, once as a program fact and once as a course fact, forcing the user to reconcile two representations before acting.

Move to one row per entity. The courses loader in `apps/web/src/routes/(admin)/admin/courses/+page.server.ts` merges course and program facts by shared id into a single fact object. The screen renders one table row per merged fact at `apps/web/src/routes/(admin)/admin/courses/+page.svelte`.

Stack identity inside the row as a strong name over a small uppercase code. Align sections, students, placements, hours and OJT start year as right aligned tabular figures. Declare the edit column last and mark it `fixed` so users cannot hide, pin or reorder it. `fixed` locks the column. It does not pin it to the row end or hold it sticky during scrolling.

Open one edit dialog per row with the entity name in the title and the stable code in the description. Keep separate save forms inside the dialog for facts with separate server actions. The courses dialog carries one form for required hours and one form for OJT start year, each with a labelled submit.

Return focus to the row edit button after save or cancel. Keep the error alert inside the dialog on failure.

## Pair B admin home from queues to next action

Watch for a symptom where equal stat cards compete across the top of a dashboard and the user must scan every card to find the urgent queue.

Move to one strongest next action region first. The admin home resolves the next action through `nextAdminAction` in `apps/web/src/lib/features/admin/home.ts` and renders the action through `home-presentation.ts` in `apps/web/src/routes/(admin)/admin/+page.svelte`.

Place setup checks beside the next action as linked rows. Each row carries a state icon, a check label, the current value and a status badge. A segmented progress bar carries an accessible count of completed checks.

Follow with work queues as compact linked cells. Each cell carries one icon, one count and one label. Tone the cell through the state or role token matching the queue meaning and always print the label text.

Render failed notices in a table where rows exist. Show a plain clean line where the queue empties.

## Pair C dense rosters

Watch for a symptom where a roster wraps every fact into tall cards, pushing the tenth student below several screens of scrolling.

Move to a dense table with a stacked name cell. The students screen at `apps/web/src/routes/(admin)/admin/students/+page.svelte` loads one server page in manual mode, links the student name to the detail screen, stacks the email under the name and carries program, section and year as quiet columns.

Carry account and placement state as text badges. Limit selectable rows through the `selectable` predicate where an action applies to a subset. Print the roster total and page through the shared pager.

Use a leaner local table where context already sits on the screen. The section detail screen shows students with name and student id only, because summary counts and section identity already occupy the regions above the table at `apps/web/src/routes/(admin)/admin/sections/[id]/+page.svelte`.

## Colour meaning across roles

Token pairs in `apps/web/src/app.css` give each role a soft fill and ink pair, each program a matching pair, and each semantic state a matching pair. Use a role pair where role identity is the fact. Use a program pair where program identity is the fact. Use a state pair where outcome is the fact.

Pair every coloured chip with text. Queue cells carry counts and labels and setup rows carry status words, so meaning survives greyscale printing and colour vision differences.

## Completion checks

- Each role screen names the owning role decision in the page header description drawn from loader facts.
- Paired screens show one representation per entity, one next action per dashboard and one dense table per roster.
- Colour choices cite a token pair from `apps/web/src/app.css` and pass in both colour modes.
- Nav destinations link to existing route files or carry an explicit note that the route awaits construction.
