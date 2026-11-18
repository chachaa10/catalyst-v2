# OJT Adviser Edge Cases and Accessibility

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the failure paths and the access needs for the adviser.
The shared edge rules live in Part A. This file holds the adviser answer.

## 2. Edge cases

| Edge case | The adviser sees | The rule |
| --- | --- | --- |
| The employer stays silent | "No employer comment." | The adviser approves. The report keeps the note. |
| The adviser rejects many times | The revision count. | The week stays in the queue. |
| The adviser changes mid-week | The queue drops the week. | The new adviser decides. |
| A late entry lands | A new revision. | The employer comments again. The adviser approves. |
| The wrong file | The file name and the week. | The adviser rejects with a reason. |
| A week has no report | The week shows as missing. | The minutes do not count. |
| A score is wrong | The form is read-only. | The admin reopens with a reason. |
| The adviser leaves | "The adviser is inactive." | The admin moves the placement. |
| The announcement meets the end | The state is expired. | The adviser posts for the next placement. |
| Two advisers decide | "The report changed. Reload it." | The second reloads. The first decision stays. |
| The queue shows a moved placement | The queue drops the report. | The new adviser sees it. |
| Double click | One decision. | The button disables on the first click. |
| Back | The queue with the filter. | The back after a decision returns to the queue. |
| Refresh | The browser warning. | The draft is kept for 10 minutes. |
| Two tabs | The conflict banner. | The second save returns a conflict. |
| Session expiry | The modal. | The draft is kept. |
| Slow upload | The file viewer progress. | The viewer does not cancel. |
| Two people | The conflict banner. | The version check. |
| Deadline | The placement end. | The announcement expires. |
| Two jobs | The role switch. | The active role holds the permission. |
| Lost link | The offline banner. | The read stays. The write is disabled. |
| Reconnect | The toast. | "You are back online." |
| Large list | The pagination. | 20 rows. The age sort. |
| Phone | The cards. | The decision bar stays at the bottom. |

## 3. Device and accessibility needs

- The desk holds the report review. The phone holds the check and the decision.
- The keyboard reaches every action. The focus ring is 2 px. The skip link sits first.
- The screen reader reads the table headers, the form labels, and the live regions.
- The page works at 200% zoom.
- The contrast passes in both themes. Orange is never a text colour.
- The touch target is 44 px on the phone.
- The desk content is 1200 px at most. The form is 720 px at most.
- The table becomes a card on the phone.
- The decision bar stays at the bottom on the phone.

## 4. Open questions and risks

- Open: the phone report review. The file viewer works. The decision bar stays at the bottom.
- Parked: the bulk approve. Each report takes one decision.
- Risk: the queue of 100 reports. The pagination and the age sort hold it.
