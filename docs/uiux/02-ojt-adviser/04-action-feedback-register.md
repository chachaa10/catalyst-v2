# OJT Adviser Action Feedback Register

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read the register

Each row holds the trigger, the acknowledge, the progress, the success, the failure, the next step, the undo, and the screen reader text.
The success and failure text is exact. A variable sits in angle brackets.
The shared patterns and templates live in Part A.
An entry with a missing field is Incomplete and counts as a silent interaction.

## 2. Register

| ID | Screen | Action | Trigger and ack | Progress | Success | Failure and fix | Next, undo, SR, others | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ADV-AF-001 | ADV-SC-002 | Filter the placements | Change a filter. The chip appears. | A table skeleton after 1 s. | "8 placements match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "8 placements match." Others: none. | Complete |
| ADV-AF-002 | ADV-SC-004 | Sort the queue | Click the age header. The arrow shows. | None. | "Sorted by age, oldest first." | "The sort did not apply. [Retry]" | Next: the queue. Undo: click the header again. SR: "Sorted by age, oldest first." Others: none. | Complete |
| ADV-AF-003 | ADV-SC-005 | Approve a report | Click "Approve". The dialog opens. | A spinner in the action after 1 s. | "Report approved. The student is told. [Next report]" | "The report was not approved. The report changed. [Reload]" | Next: the next report. Undo: none. SR: "Report approved." Others: the student. | Complete |
| ADV-AF-004 | ADV-SC-005 | Reject a report | Click "Reject". The dialog opens. | A spinner in the action after 1 s. | "Report rejected. The student sees the reason." | "The report was not rejected. `The reason is needed.` [Enter a reason]" | Next: the queue. Undo: none. SR: "Report rejected." Others: the student. | Complete |
| ADV-AF-005 | ADV-SC-005 | Download the file | Click "Download". The button shows a pressed state. | A spinner in the button after 1 s. | "The file downloads." | "The file did not download. [Retry]" | Next: the file. Undo: none. SR: "File download started." Others: none. | Complete |
| ADV-AF-006 | ADV-SC-003 | Open the evaluation | Click "Open evaluation". The button shows a pressed state. | The form skeleton. | "The evaluation opens." | "The evaluation did not open. [Retry]" | Next: the evaluation form. Undo: none. SR: "Evaluation form." Others: none. | Complete |
| ADV-AF-007 | ADV-SC-006 | Save the draft | Click "Save draft". The button shows a pressed state. | A spinner in the button after 1 s. | "Draft saved. [Resume]" | "The draft was not saved. `<reason>`. [Retry]" | Next: the form. Undo: none. SR: "Draft saved." Others: none. | Complete |
| ADV-AF-008 | ADV-SC-006 | Submit the evaluation | Click "Submit". The dialog opens. | A spinner in the action after 1 s. | "Evaluation submitted. The employer scores show." | "The evaluation was not submitted. Enter a score for each criterion. [Fix the scores]" | Next: the placement. Undo: none. SR: "Evaluation submitted." Others: none. | Complete |
| ADV-AF-009 | ADV-SC-007 | Confirm the completion | Click "Confirm". The dialog opens. | A spinner in the action after 1 s. | "Completion confirmed. The student is told." | "The completion was not confirmed. The employer has not confirmed. [View the employer]" | Next: the placement. Undo: none. SR: "Completion confirmed." Others: the student. | Complete |
| ADV-AF-010 | ADV-SC-009 | Post an announcement | Click "Save". The button shows a pressed state. | A spinner in the button after 1 s. | "Announcement posted. [View it]" | "The announcement was not posted. `<field error>`. Fix the field and save again." | Next: the announcements. Undo: none. SR: "Announcement posted." Others: the section course. | Complete |
| ADV-AF-011 | ADV-SC-009 | Edit an announcement | Click "Save". The button shows a pressed state. | A spinner in the button after 1 s. | "Announcement updated." | "The announcement was not updated. `<field error>`. Fix the field and save again." | Next: the announcements. Undo: none. SR: "Announcement updated." Others: the section course. | Complete |
| ADV-AF-012 | ADV-SC-008 | Remove an announcement | Click "Remove". The dialog opens. | A spinner in the action after 1 s. | "Announcement removed. [Undo]" | "The announcement was not removed. `<reason>`. [Retry]" | Next: the announcements. Undo: the undo bar, 10 s. SR: "Announcement removed. Undo." Others: the section course. | Complete |
| ADV-AF-013 | ADV-SC-010 | Filter the workload | Change a filter. The chip appears. | A table skeleton. | "12 rows match." | "The filter did not apply. [Retry]" | Next: the report. Undo: "Clear all". SR: "12 rows match." Others: none. | Complete |
| ADV-AF-014 | ADV-SC-010 | Export the workload | Click "Export". The button shows a pressed state. | A spinner in the button after 1 s. | "The export started. [Download]" | "The export did not start. [Retry]" | Next: the download. Undo: none. SR: "Export started." Others: none. | Complete |

## 3. Incomplete entries

None.

## 4. Silent actions

None. The adviser register holds 14 actions and each entry is Complete.
