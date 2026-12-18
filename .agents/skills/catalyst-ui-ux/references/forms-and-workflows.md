# Forms and workflows

## Server validation pattern

Admin forms in this repository carry the `novalidate` attribute and post through SvelteKit form actions with `use:enhance`. The matching `+page.server.ts` file decodes submitted data with Effect Schema, applies a server side save through the core layer, records a flash message and redirects with status 303 on success. The courses actions in `apps/web/src/routes/(admin)/admin/courses/+page.server.ts` show the full pattern for two related saves.

Keep `novalidate` on the form. Native browser bubbles stay out of the flow and the server error text becomes the single validation voice. Keep `required`, `min` and `max` attributes as progressive hints where existing screens carry them.

Render the server error in a `role` alert region with the danger state tokens. The courses dialog keeps the alert inside the dialog and shows it only where the failing save belongs to the open entity.

Preserve user input after a failed save by binding field values to loader facts or submitted state already held by the screen. A failed save returns the user to the same fields with values intact.

## Field structure

Compose fields from `Field` and `FieldLabel` under `apps/web/src/lib/components/ui/field/index.js`. Give every input a stable `id` and point the label `for` attribute at that id.

Name dialog field ids after the entity and the fact. The courses dialog builds ids from the course id plus the field name so two dialogs never share an id.

Group related fields under a visible heading or within one bordered region. Place the submit action after the last field in reading order and give it a verb plus object label such as `Save hours` or `Save section`.

## Pending state

Set a busy flag from the `use:enhance` lifecycle at submit time. Disable the submit control while busy, expose busy state through `aria-busy` and change the label to the action in progress. The admin home daily jobs button shows the pattern with a running label during execution.

Clear the busy flag on every outcome path. A stuck disabled control after an error blocks recovery and fails review.

Use the shared `ConfirmAction` component under `apps/web/src/lib/admin/components/confirm-action.svelte` for consequential actions. The component sets busy state on submit capture, disables the confirm control and closes the dialog on update.

## Errors and recovery

Show field level guidance from server messages next to the field group. Show entity level failures in the alert region at the top of the form or dialog.

Keep the dialog open on failure. The courses dialog tracks the failing course id and keeps the editor open so the user corrects the same fact without reopening the row.

Offer a retry path from error states through `FeedbackState` with a link back to the screen, as list screens do for failed reads.

State the consequence of a destructive action in the confirmation description. Archive and restore flows in the section detail screen use `ConfirmAction` with a reason field, and the archive variant requires the reason.

## Undo and confirmation choices

Prefer a reversible action with a visible restore path where the domain supports reversal. The section archive flow pairs archiving with a restore action on the same screen.

Reserve confirmation dialogs for actions that are hard to reverse, affect other people, or destroy records. Confirmation copy names the object, the effect and the reversal path where one exists.

## Keyboard and focus

Dialogs come from the dialog part under `apps/web/src/lib/components/ui/dialog/index.js`. Open dialogs from a labelled trigger, keep focus inside the dialog while open and return focus to the trigger on close.

Restore focus explicitly after a programmatic close. The courses screen returns focus to the row edit button with the entity id after save or cancel. Reuse that pattern, including tick based focus after the dialog closes.

Keep tab order equal to visual order. Aim primary actions and inputs at a comfortable height of 44 pixels on admin screens, following the `min-h-11` pattern. Treat 44 pixels as a design aim for those controls rather than a blanket rule for every dense control on the screen.

Show errors to keyboard users through the alert region and move focus to the first field needing correction where the server names a field.

## Continuity across a workflow

Carry the object identity into every step. Dialog titles name the entity and descriptions repeat the stable identifier, following the courses dialog pattern.

Keep the surrounding page context visible behind dialogs. Breadcrumbs from `apps/web/src/lib/admin/navigation.ts` hold the section and page trail on admin detail screens.

Confirm success with a flash message naming the saved fact. The courses actions flash distinct messages for a changed save and an unchanged save, so the user learns whether data moved.

Close multi step flows back at the list or detail screen holding the updated fact. Avoid a dead end screen after save.

## Filter forms

Search and filter forms use method GET and keep state in the URL. The shared `FilterBar` under `apps/web/src/lib/admin/components/filter-bar.svelte` and the pager preserve `search` and `status` parameters across pages.

Label GET forms with the field they control. The permissions screen labels the resource group select and describes the save scope beside the control.

## Completion checks

- A failed server validation keeps entered values, keeps the dialog open and shows the server message in an alert region.
- Pending state disables the submit control, changes the label and clears on success and on failure.
- Cancel closes the dialog without a mutation and returns focus to the trigger.
- Keyboard only completion reaches the primary action and every field label announces its control.
- Success lands on a screen showing the updated fact with a flash message naming the change.
