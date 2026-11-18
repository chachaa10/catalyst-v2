# Component Library

Scope: shared (Part A6)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the component set, the eight states, and the rules on top.
The design system holds the primitives. This file holds the use.
A role layout links here and does not restate a component.

## 2. Component list

- Button: primary, secondary, ghost, danger, icon.
- Link.
- Input, text area, select, checkbox, radio, date picker, file upload.
- Table, card, tab, menu, dialog, badge, toast, pagination.
- Banner, empty state, skeleton.

## 3. Component states

Every component holds eight states: normal, hover, pressed, focus, disabled, loading, error, and success.
A component that cannot hold a state shows "n/a" in the matrix.
A component with no state is not ready.

| Component | Normal | Hover | Pressed | Focus | Disabled | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Button primary | Blue fill | Darker blue | Darker blue, inset | 2 px ring | 40% opacity, no pointer | Spinner and label | n/a | n/a |
| Button secondary | White and line | Subtle fill | Subtle fill, inset | 2 px ring | 40% opacity | Spinner and label | n/a | n/a |
| Button ghost | Text only | Subtle fill | Subtle fill | 2 px ring | 40% opacity | Spinner and label | n/a | n/a |
| Button danger | Red fill, dialog only | Darker red | Darker red | 2 px ring | 40% opacity | Spinner and label | n/a | n/a |
| Link | Blue text | Underline | Underline | 2 px ring | Muted, no underline | n/a | n/a | n/a |
| Input | White and line | Line darkens | n/a | 2 px ring | Subtle fill | Spinner at the right | Red line and text | Green line and check |
| Select | White and line | Line darkens | n/a | 2 px ring | Subtle fill | Spinner | Red line and text | n/a |
| Checkbox and radio | 20 px box | Line darkens | n/a | 2 px ring | 40% opacity | n/a | Red line and text | n/a |
| Date picker | Input and calendar button | Button fill | n/a | 2 px ring | Subtle fill | n/a | Red line and text | n/a |
| File upload | Dashed zone on a desk, button on a phone | Line darkens | n/a | 2 px ring | 40% opacity | Progress bar | Red line and text | Green check |
| Table row | White | Subtle fill | Selected blue-soft | 2 px ring | n/a | Skeleton row | Banner above | n/a |
| Card | White and line | Line darkens | n/a | 2 px ring if clickable | n/a | Skeleton | Error line | n/a |
| Tab | Muted text | Ink | n/a | 2 px ring | 40% opacity | n/a | n/a | n/a |
| Menu item | White | Subtle fill | Subtle fill | 2 px ring | 40% opacity | n/a | n/a | n/a |
| Dialog | White, 560 px | n/a | n/a | Focus trap | n/a | Spinner in the action | Error line | n/a |
| Badge | Soft fill | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Toast | White, line, icon | n/a | n/a | n/a | n/a | n/a | Red icon | Green icon |
| Pagination | White | Subtle fill | n/a | 2 px ring | 40% opacity | n/a | n/a | n/a |

## 4. Buttons

- One primary button per screen.
- The primary button sits at the right of the page title on a desk and under the title on a phone.
- The danger button is filled only inside a confirmation dialog.
- A loading button keeps its width. It shows a spinner and the same verb: "Saving changes".
- A disabled button holds the reason next to it. The reason follows A4.
- The button height is 44 px. A small button is 36 px and sits only in a table row.
- An icon button holds an `aria-label`.

## 5. Forms

- The label sits on top of the field.
- The input height is 48 px.
- The helper text sits under the label.
- The error sits under the field.
- A field that the user must fill holds a marker.
- A placeholder is never the label.
- Validation runs on blur and on submit, not while typing. A password strength meter is the exception.
- The error stays until the value is valid.
- A failed submit keeps every typed value.
- The first invalid field gets the focus.
- A long form uses sections with a heading. It does not use a dialog.
- After a failed submit, a summary at the top lists the errors and links to each field.

## 6. Tables

- The header sits on the subtle surface. The label is 13 px.
- The header stays at the top of a long list.
- Lines are 1 px. No zebra stripes.
- The row height is 56 px.
- The row action menu sits at the end.
- The sorted column shows an arrow.
- A checkbox column appears when the table holds a bulk action.
- The bulk bar appears above the table when a row is selected. It shows "3 selected" and the actions.
- On a phone the table becomes a card. The card holds the title, the status, two facts, and the menu.
- The empty state replaces the table body. The header stays.
- The pagination sits under the table: "Showing 1-20 of 120" and the page controls.

## 7. Cards

- The card holds a 16 px radius, 24 px padding, and a 1 px line.
- No shadow. A shadow appears only on a floating element.
- A card holds a title, a status, two or three facts, and one action.
- A clickable card holds a focus ring and a darker line on hover.
- A card never holds a table.

## 8. Tabs and menus

- Tabs sit on a line under the page title.
- The active tab holds a blue underline.
- A tab may hold a count badge.
- The tab list scrolls on a phone.
- A menu item is 44 px high.
- The destructive item sits at the end, after a line.
- A menu closes on Esc, on a click outside, and on a choice.

## 9. Dialogs

- The dialog is 560 px wide at most on a desk. On a phone it is the full width minus 32 px.
- The dialog holds a title, one line, one short field, and two buttons.
- Cancel sits on the left. The action sits on the right.
- Esc closes the dialog unless the user must choose.
- The focus stays inside the dialog and returns to the trigger on close.
- A dialog never holds a long form.

## 10. Status labels

- A status label holds a word and a 14 px icon.
- The colour adds emphasis: green for success, amber for warning, red for danger, blue for active, and gray for neutral.
- No dot alone. The label holds the word.
- The status words are: Draft, Submitted, Approved, Rejected, Active, Completed, Overdue, Suspended, and Pending.

## 11. Open questions and risks

- Risk: a phone card hides a column. The card holds the two most important facts.
- Risk: a sticky header on a phone covers the first card. The header stays at the top of the list, not the screen.
