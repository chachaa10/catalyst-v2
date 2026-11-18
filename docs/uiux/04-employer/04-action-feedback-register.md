# Employer Action Feedback Register

Role: Employer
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
| EMP-AF-001 | EMP-SC-002 | Register a company | Click "Save changes". The button shows a pressed state. | A spinner in the button after 1 s. | "Company saved. The admin sees it." | "The company was not saved. `<field error>`. Fix the field and save again." | Next: the company. Undo: none. SR: "Company saved." Others: the admin. | Complete |
| EMP-AF-002 | EMP-SC-002 | Edit the company | Click "Save changes". The button shows a pressed state. | A spinner in the button after 1 s. | "Company updated." | "The company was not saved. `<field error>`. Fix the field and save again." | Next: the company. Undo: none. SR: "Company updated." Others: the admin. | Complete |
| EMP-AF-003 | EMP-SC-003 | Join a company | Click "Send request". The button shows a pressed state. | A spinner in the button after 1 s. | "Request sent. The admin sees it." | "The request was not sent. `<reason>`. [Retry]" | Next: the membership. Undo: none. SR: "Request sent." Others: the admin. | Complete |
| EMP-AF-004 | EMP-SC-004 | Upload a document | Choose a file. The file name shows. | A progress bar. | "Document uploaded." | "The document was not uploaded. `<error>`. [Choose another file]" | Next: the documents. Undo: none. SR: "Document uploaded." Others: the admin. | Complete |
| EMP-AF-005 | EMP-SC-005 | Open a case | Click "Open case". The button shows a pressed state. | A spinner in the button after 1 s. | "Case opened." | "The case was not opened. `<reason>`. [Retry]" | Next: the case. Undo: none. SR: "Case opened." Others: the admin. | Complete |
| EMP-AF-006 | EMP-SC-005 | Submit a case | Click "Submit case". The button shows a pressed state. | A spinner in the button after 1 s. | "Case submitted. The admin sees it." | "The case was not submitted. The evidence is incomplete. [Add the evidence]" | Next: the waiting page. Undo: none. SR: "Case submitted." Others: the admin. | Complete |
| EMP-AF-007 | EMP-SC-007 | Create a posting | Click "Save draft". The button shows a pressed state. | A spinner in the button after 1 s. | "Posting saved as a draft." | "The posting was not saved. `<field error>`. Fix the field and save again." | Next: the postings. Undo: none. SR: "Posting saved as a draft." Others: none. | Complete |
| EMP-AF-008 | EMP-SC-007 | Edit a posting | Click "Save draft". The button shows a pressed state. | A spinner in the button after 1 s. | "Posting updated." | "The posting was not saved. `<field error>`. Fix the field and save again." | Next: the postings. Undo: none. SR: "Posting updated." Others: none. | Complete |
| EMP-AF-009 | EMP-SC-007 | Publish a posting | Click "Publish". The dialog opens. | A spinner in the action after 1 s. | "Posting published. The students see it." | "The posting was not published. The MOA is not valid. [View the documents]" | Next: the posting. Undo: none. SR: "Posting published." Others: the students. | Complete |
| EMP-AF-010 | EMP-SC-008 | Close a posting | Click "Close". The dialog opens. | A spinner in the action after 1 s. | "Posting closed. The students no longer see it." | "The posting was not closed. `<reason>`. [Retry]" | Next: the posting. Undo: none. SR: "Posting closed." Others: the students. | Complete |
| EMP-AF-011 | EMP-SC-008 | Reopen a posting | Click "Reopen". The dialog opens. | A spinner in the action after 1 s. | "Posting reopened." | "The posting was not reopened. `<reason>`. [Retry]" | Next: the posting. Undo: none. SR: "Posting reopened." Others: the students. | Complete |
| EMP-AF-012 | EMP-SC-006 | Filter the postings | Change a filter. The chip appears. | A table skeleton after 1 s. | "8 postings match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "8 postings match." Others: none. | Complete |
| EMP-AF-013 | EMP-SC-010 | Review an application | Click "Move to interview". The button shows a pressed state. | A spinner in the button after 1 s. | "Application moved to Interview." | "The application was not moved. `<reason>`. [Retry]" | Next: the application. Undo: none. SR: "Application moved to Interview." Others: the student. | Complete |
| EMP-AF-014 | EMP-SC-010 | Reject an application | Click "Reject". The dialog opens. | A spinner in the action after 1 s. | "Application rejected. The student sees the reason." | "The application was not rejected. The reason is needed. [Enter a reason]" | Next: the applications. Undo: none. SR: "Application rejected." Others: the student. | Complete |
| EMP-AF-015 | EMP-SC-009 | Filter the applications | Change a filter. The chip appears. | A table skeleton. | "5 applications match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "5 applications match." Others: none. | Complete |
| EMP-AF-016 | EMP-SC-011 | Record an interview | Click "Save". The button shows a pressed state. | A spinner in the button after 1 s. | "Interview saved." | "The interview was not saved. Choose a future date. [Fix the date]" | Next: the application. Undo: none. SR: "Interview saved." Others: none. | Complete |
| EMP-AF-017 | EMP-SC-012 | Send an offer | Click "Send offer". The button shows a pressed state. | A spinner in the button after 1 s. | "Offer sent. The student has 7 days to accept." | "The offer was not sent. The deadline is in the past. [Choose a later date]" | Next: the application. Undo: none. SR: "Offer sent." Others: the student. | Complete |
| EMP-AF-018 | EMP-SC-012 | Withdraw an offer | Click "Withdraw". The dialog opens. | A spinner in the action after 1 s. | "Offer withdrawn. The student is told." | "The offer was not withdrawn. The reason is needed. [Enter a reason]" | Next: the application. Undo: none. SR: "Offer withdrawn." Others: the student. | Complete |
| EMP-AF-019 | EMP-SC-015 | Approve a time entry | Click "Approve". The confirmation opens. | A spinner in the action after 1 s. | "Time entry approved. 8 h added." | "The time entry was not approved. `<reason>`. [Retry]" | Next: the placement. Undo: none. SR: "Time entry approved." Others: the student. | Complete |
| EMP-AF-020 | EMP-SC-015 | Reject a time entry | Click "Reject". The dialog opens. | A spinner in the action after 1 s. | "Time entry rejected. The student sees the reason." | "The time entry was not rejected. The reason is needed. [Enter a reason]" | Next: the placement. Undo: none. SR: "Time entry rejected." Others: the student. | Complete |
| EMP-AF-021 | EMP-SC-014 | Comment on a report | Click "Save comment". The button shows a pressed state. | A spinner in the button after 1 s. | "Comment saved." | "The comment was not saved. The comment is too long. [Shorten the comment]" | Next: the report. Undo: none. SR: "Comment saved." Others: the adviser. | Complete |
| EMP-AF-022 | EMP-SC-016 | Submit an evaluation | Click "Submit". The confirmation opens. | A spinner in the action after 1 s. | "Evaluation submitted. The completion can start." | "The evaluation was not submitted. Enter a score for each criterion. [Fix the scores]" | Next: the placement. Undo: none. SR: "Evaluation submitted." Others: the adviser. | Complete |
| EMP-AF-023 | EMP-SC-017 | Confirm the completion | Click "Confirm". The confirmation opens. | A spinner in the action after 1 s. | "Completion confirmed. The student is told." | "The completion was not confirmed. The evaluation is missing. [View the evaluation]" | Next: the placement. Undo: none. SR: "Completion confirmed." Others: the student and the adviser. | Complete |
| EMP-AF-024 | EMP-SC-013 | Filter the placements | Change a filter. The chip appears. | A table skeleton. | "8 placements match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "8 placements match." Others: none. | Complete |
| EMP-AF-025 | EMP-SC-018 | Export the company report | Click "Export". The button shows a pressed state. | A spinner in the button after 1 s. | "The export started. [Download]" | "The export did not start. [Retry]" | Next: the download. Undo: none. SR: "Export started." Others: none. | Complete |

## 3. Incomplete entries

None.

## 4. Silent actions

None. The employer register holds 25 actions and each entry is Complete.
