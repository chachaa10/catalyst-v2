# Auditor Action Feedback Register

Role: Company Auditor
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
| AUD-AF-001 | AUD-SC-001 | Claim a case | Click "Claim". The button shows a pressed state. | A spinner in the button after 1 s. | "Case claimed. The queue shows it." | "The case was not claimed. Another auditor holds it. [Back to the queue]" | Next: the case. Undo: none. SR: "Case claimed." Others: the admin. | Complete |
| AUD-AF-002 | AUD-SC-002 | Open the evidence file | Click the file name. The row shows a pressed state. | A spinner in the panel after 1 s. | "The file opened." | "The file did not open. [Retry]" | Next: the case. Undo: none. SR: "The file opened." Others: none. | Complete |
| AUD-AF-003 | AUD-SC-003 | Approve the case | Click "Submit decision". The button shows a pressed state. | A spinner in the button after 1 s. | "Case approved. The accreditation starts." | "The case was not approved. The evidence is incomplete. [Back to the case]" | Next: the queue. Undo: none. SR: "Case approved." Others: the employer and the admin. | Complete |
| AUD-AF-004 | AUD-SC-003 | Reject the case | Click "Submit decision". The button shows a pressed state. | A spinner in the button after 1 s. | "Case rejected. The employer sees the failed item." | "The case was not rejected. Name the failed item. [Choose the item]" | Next: the queue. Undo: none. SR: "Case rejected." Others: the employer and the admin. | Complete |
| AUD-AF-005 | AUD-SC-004 | Declare a conflict | Click "Declare". The button shows a pressed state. | A spinner in the button after 1 s. | "Conflict declared. The case returns to the queue." | "The conflict was not declared. Describe the link. [Enter the link]" | Next: the queue. Undo: none. SR: "Conflict declared." Others: the admin. | Complete |
| AUD-AF-006 | AUD-SC-001 | Filter the case queue | Change a filter. The chip appears. | A table skeleton after 1 s. | "4 cases match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "4 cases match." Others: none. | Complete |
| AUD-AF-007 | AUD-SC-005 | Filter the compliance report | Change a filter. The chip appears. | A table skeleton. | "3 cases match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "3 cases match." Others: none. | Complete |
| AUD-AF-008 | AUD-SC-005 | Export the compliance report | Click "Export". The button shows a pressed state. | A spinner in the button after 1 s. | "The export started. [Download]" | "The export did not start. [Retry]" | Next: the download. Undo: none. SR: "Export started." Others: none. | Complete |

## 3. Incomplete entries

None.

## 4. Silent actions

None. The auditor register holds 8 actions and each entry is Complete.
