# Student Action Feedback Register

Role: Student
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
| STU-AF-001 | STU-SC-003 | Filter the postings | Change a filter. The chip appears. | A card skeleton after 1 s. | "12 postings match." | "The filter did not apply. [Retry]" | Next: the list. Undo: "Clear all". SR: "12 postings match." Others: none. | Complete |
| STU-AF-002 | STU-SC-005 | Upload the resume | Choose a file. The file name shows. | A progress bar. | "The resume is ready. [Replace]" | "The file was not added. Choose a PDF file. [Choose another file]" | Next: the form. Undo: replace. SR: "Resume ready." Others: none. | Complete |
| STU-AF-003 | STU-SC-005 | Upload the cover letter | Choose a file. The file name shows. | A progress bar. | "The cover letter is ready. [Replace]" | "The file was not added. Choose a PDF file. [Choose another file]" | Next: the form. Undo: replace. SR: "Cover letter ready." Others: none. | Complete |
| STU-AF-004 | STU-SC-005 | Accept the consent | Click the checkbox. The check shows. | None. | "Consent accepted. The apply button is ready." | "The consent is needed to apply." | Next: the form. Undo: uncheck. SR: "Consent accepted." Others: none. | Complete |
| STU-AF-005 | STU-SC-005 | Submit the application | Click "Submit application". The button shows a pressed state. | A spinner in the button after 1 s. | "Application sent. The employer is told. [View the application]" | "The application was not sent. `<reason>`. [Retry]" | Next: the application. Undo: none. SR: "Application sent." Others: the employer. | Complete |
| STU-AF-006 | STU-SC-007 | Withdraw the application | Click "Withdraw". The dialog opens. | A spinner in the action after 1 s. | "Application withdrawn. The employer is told." | "The application was not withdrawn. `<reason>`. [Retry]" | Next: the applications. Undo: none. SR: "Application withdrawn." Others: the employer. | Complete |
| STU-AF-007 | STU-SC-007 | Apply again | Click "Apply again". The dialog opens. | A spinner in the action after 1 s. | "Application sent again. The employer is told." | "The application was not sent. `<reason>`. [Retry]" | Next: the application. Undo: none. SR: "Application sent again." Others: the employer. | Complete |
| STU-AF-008 | STU-SC-007 | Accept the offer | Click "Accept". The dialog opens. | A spinner in the action after 1 s. | "Offer accepted. The employer is told. [View the placement]" | "The offer was not accepted. The offer expired. [View the application]" | Next: the placement. Undo: none. SR: "Offer accepted." Others: the employer. | Complete |
| STU-AF-009 | STU-SC-007 | Decline the offer | Click "Decline". The dialog opens. | A spinner in the action after 1 s. | "Offer declined. The employer is told." | "The offer was not declined. The offer expired. [View the application]" | Next: the applications. Undo: none. SR: "Offer declined." Others: the employer. | Complete |
| STU-AF-010 | STU-SC-009 | Save the time entry draft | Click "Save draft". The button shows a pressed state. | A spinner in the button after 1 s. | "Draft saved. [Resume]" | "The draft was not saved. `<reason>`. [Retry]" | Next: the form. Undo: none. SR: "Draft saved." Others: none. | Complete |
| STU-AF-011 | STU-SC-009 | Submit the time entry | Click "Save the entry". The button shows a pressed state. | A spinner in the button after 1 s. | "Time entry saved. 486 h of 500 h." | "The time entry was not saved. The entry overlaps another entry. [Fix the time]" | Next: the placement. Undo: none. SR: "Time entry saved." Others: none. | Complete |
| STU-AF-012 | STU-SC-010 | Upload the weekly report | Click "Upload report". The button shows a pressed state. | A progress bar. | "Report uploaded. The adviser is told. [View the report]" | "The report was not uploaded. The week is not open. [Choose another week]" | Next: the placement. Undo: none. SR: "Report uploaded." Others: the adviser. | Complete |
| STU-AF-013 | STU-SC-013 | Send the data request | Click "Send request". The button shows a pressed state. | A spinner in the button after 1 s. | "Request sent. The admin is told. [View the request]" | "The request was not sent. `<field error>`. Fix the field and send again." | Next: the record. Undo: none. SR: "Request sent." Others: the admin. | Complete |
| STU-AF-014 | STU-SC-014 | Send the program change | Click "Send request". The button shows a pressed state. | A spinner in the button after 1 s. | "Request sent. The admin is told. [View the request]" | "The request was not sent. A live placement blocks the change. [View the placement]" | Next: the record. Undo: none. SR: "Request sent." Others: the admin. | Complete |

## 3. Incomplete entries

None.

## 4. Silent actions

None. The student register holds 14 actions and each entry is Complete.
