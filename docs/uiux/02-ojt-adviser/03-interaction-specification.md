# OJT Adviser Interaction Specification

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes what each element does when the adviser uses it.
The shared rules live in Part A. This file holds the adviser behavior.
The feedback text lives in the action feedback register.

## 2. Shared list behavior

- A row opens the record.
- The search waits 300 ms.
- A filter narrows the list and updates the count.
- A sort header toggles the direction.
- The pagination loads the page.
- A tab holds the URL.
- The back returns with the filter.
- The table becomes a card on the phone.

## 3. Screen interaction table

| Screen | Element | Behavior |
| --- | --- | --- |
| Home | "Review the oldest" | Opens the oldest report. |
| Home | Queue card | Opens the queue. |
| Home | Evaluations card | Opens the completion list. |
| Home | Placements card | Opens the placements. |
| Placements | Row | Opens the placement. |
| Placements | Filter | Narrows the list. |
| Placement detail | Tab | The record, the time entries, and the reports. |
| Placement detail | "Open evaluation" | Opens the evaluation form. |
| Placement detail | "Open completion" | Opens the completion. |
| Queue | Row | Opens the report. |
| Queue | Sort | The age, the oldest first. |
| Report detail | "Approve" | The confirmation. |
| Report detail | "Reject" | The reason dialog. |
| Report detail | "Download" | The file. |
| Evaluation | Score | The 1-5 radio. |
| Evaluation | "Save draft" | Saves the draft. |
| Evaluation | "Submit" | The confirmation. |
| Completion | "Confirm" | The confirmation. |
| Announcements | "Create" | Opens the form. |
| Announcements | Row | Opens the form. |
| Announcements | "Remove" | The dialog. |
| Announcement form | "Save" | Saves the announcement. |
| Announcement form | "Remove" | The dialog. |
| Workload | Filter | Narrows the rows. |
| Workload | "Export" | Starts the export. |

## 4. Destructive actions

| Action | Confirmation | Reason | After |
| --- | --- | --- | --- |
| Reject a report | "Reject this report? The student sees the reason." | Yes, 10-500 | The report is rejected. The student is told. |
| Remove an announcement | "Remove this announcement? The students no longer see it." | No | The board drops it. The undo bar stays 10 s. |
| Confirm the completion | "Confirm the completion? The student gets the final record." | No | The completion is confirmed. The student is told. |

The rejection has no undo. The student uploads a new revision.
The removal has a 10 s undo.
The confirmation has no undo. The admin reopens with a reason.

## 5. Disabled controls

| Control | Reason | How to enable |
| --- | --- | --- |
| Confirm the completion | The employer has not confirmed. | The employer confirms first. |
| The evaluation form | The evaluation is submitted. | The form is read-only. |
| The report decision | The report changed. | Reload the report. |
| The announcement end date | The end date is after the placement end. | Choose an earlier date. |

The reason sits next to the control.

## 6. Notifications and cross-role feedback

| Event | The adviser is told | How |
| --- | --- | --- |
| The employer comments | Yes | The queue and the bell |
| The student uploads a revision | Yes | The queue and the bell |
| The employer confirms | Yes | The completion list and the bell |
| The admin moves a placement | Yes | The queue drops the report |

The adviser sends:
- The report decision to the student.
- The completion to the student.
- The announcement to the section course.

## 7. Bulk work

None. Each report takes one decision.

## 8. Cross-screen actions

- The bell opens the notice panel.
- The account menu holds the theme switch and the sign-out.
- The back returns to the queue with the filter.
- The refresh in the evaluation shows the browser warning. The draft is kept.
- A second tab holds the same session. A save in one tab shows the conflict in the other.
- The keyboard: Tab moves, Enter opens, Space selects, Esc closes a dialog.

## 9. Open questions and risks

- Open: the phone report review. The file viewer works. The decision bar stays at the bottom.
- Parked: the bulk approve. Each report takes one decision.
- Risk: the queue of 100 reports. The pagination and the age sort hold it.
