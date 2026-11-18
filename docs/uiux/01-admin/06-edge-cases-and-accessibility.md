# Admin Edge Cases and Accessibility

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the failure paths and the access needs for the admin.
The shared edge rules live in Part A. This file holds the admin answer.
The open questions sit in the last section.

## 2. Edge cases

| Edge case | The admin sees | The rule |
| --- | --- | --- |
| Double click | One save. | The button disables on the first click. The second click is ignored. |
| Back | The list with the filter. | The back after a save returns to the list. The back before a save asks "Discard the changes?". |
| Refresh | The browser warning. | The draft is kept for 10 minutes. |
| Two tabs | The conflict banner. | The second save returns a conflict. |
| Session expiry | The modal. | The draft is kept. |
| Slow upload | The progress bar. | "Keep this page open." The upload does not cancel. |
| Wrong file | The file error. | "Choose a CSV file." The file is not kept. |
| Two people | The conflict banner. | The version check. |
| Deadline | The term state. | The save returns "The term is closed." |
| Two jobs | The role switch. | The active role holds the permission. |
| Lost link | The offline banner. | The read stays. The write is disabled. |
| Reconnect | The toast. | "You are back online." |
| Large list | The pagination. | 20 rows. The filter. |
| Phone | The cards. | The matrix holds one role. |
| Hours change | The live placements keep the old hours. | The form shows the live count. |

## 3. Device and accessibility needs

- The desk is the main device. The phone holds the read and the simple action.
- The keyboard reaches every action. The focus ring is 2 px. The skip link sits first.
- The screen reader reads the table headers, the form labels, and the live regions.
- The page works at 200% zoom.
- The contrast passes in both themes. Orange is never a text colour.
- The touch target is 44 px on the phone.
- The hours field shows the unit next to the value.
- The desk content is 1200 px at most. The form is 720 px at most.
- The table becomes a card on the phone.
- The matrix holds one role at a time on the phone.

## 4. Open questions and risks

- Open: the admin phone write. The desk is the main. The phone holds the read and the simple action.
- Open: the import on a phone. The file picker works. The preview holds the cards.
- Open: the matrix on a phone. One role at a time.
- Risk: the 500-row import on a slow link.
- Risk: the email cap delays a notice. The queue holds it.
