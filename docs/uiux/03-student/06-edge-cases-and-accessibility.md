# Student Edge Cases and Accessibility

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the failure paths and the access needs for the student.
The shared edge rules live in Part A. This file holds the student answer.

## 2. Edge cases

| Edge case | The student sees | The rule |
| --- | --- | --- |
| The deadline passes | "The deadline passed." | The apply button disables. The card shows "Closed". |
| The offer expires | "The offer expired." | The accept and decline disable. |
| The wrong file | "Choose a PDF file." | The file is not kept. |
| The time entry overlaps | "The entry overlaps another entry." | The save blocks. The student fixes the time. |
| The week is not open | "The week is not open." | The upload blocks. |
| The program change with a live placement | "A live placement blocks the change." | The send disables. |
| The second student record | "This record is not yours." | The page hides. |
| The late report | The "Late" badge. | The adviser sees it. The upload works. |
| The low-end phone | The cards and the text. | No heavy image. The font is 16 px. |
| The 10 MB upload | The progress bar. | The retry. The file stays. |
| The reapply | "Apply again" once. | The second withdrawal blocks a third try. |
| The missing report | The Home next step. | The report upload. |
| Double click | One submit. | The button disables. |
| Back | The list with the filter. | The back after a save returns. |
| Refresh | The browser warning. | The draft is kept. |
| Two tabs | The conflict banner. | The version check. |
| Session expiry | The modal. | The draft is kept. |
| Slow link | The offline banner. | The read stays. The write disables. |
| Reconnect | The toast. | "You are back online." |
| Two people | The conflict. | The version check. |
| Two jobs | The role switch. | The active role holds the permission. |
| Large list | The pagination. | 10 rows on the phone. |
| The phone | The cards. | One column. |
| The offer deadline | The countdown. | The bell and the email. |

## 3. Device and accessibility needs

- The phone is the main device. The screen is 360 px.
- The bottom bar is 56 px. The sticky action sits above it.
- The file picker opens the phone files.
- The keyboard reaches every action. The focus ring is 2 px. The skip link sits first.
- The screen reader reads the card titles, the form labels, and the live regions.
- The page works at 200% zoom.
- The contrast passes in both themes. Orange is never a text colour.
- The touch target is 44 px.
- The desk holds the same order with two columns for the cards.

## 4. Open questions and risks

- Open: the applications sit under "More". The Home next step links to the offer.
- Risk: the 10 MB upload on a slow link. The progress bar and the retry hold it.
- Risk: the late report. The upload shows "Late" and the adviser sees it.
