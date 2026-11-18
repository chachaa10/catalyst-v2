# Admin Interaction Specification

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes what each element does when the admin uses it.
The shared rules live in Part A. This file holds the admin behavior.
The feedback text lives in the action feedback register.

## 2. Shared list behavior

- A row opens the record. The row menu stops the click.
- The search waits 300 ms.
- A filter narrows the list and updates the count.
- A sort header toggles the direction.
- The pagination loads the page.
- A tab holds the URL.
- The back returns with the filter.
- A double click runs one action.
- The table becomes a card on the phone.

## 3. Screen interaction table

| Screen | Element | Behavior |
| --- | --- | --- |
| Home | Queue card | Opens the list with the state filter. |
| Home | Quick link | Opens the import, the term form, or the reports. |
| Terms | Create | Opens the form with empty fields. |
| Term form | Save | Validates and saves. The list returns. |
| Term form | Set active | The confirmation. The old term closes. |
| Term form | Close | The confirmation. No new placement can start. |
| Sections | Create | Opens the form with empty fields. |
| Section form | Save | Validates and saves. |
| Section courses | Create | Opens the form with empty fields. |
| Section course form | Save | Validates and saves. |
| Section course form | Change adviser | The confirmation. The audit row. |
| Holidays | Add | Opens the date form. |
| Holidays | Remove | The confirmation. The undo bar. |
| Students | Import | Opens the import screen. |
| Students | Create accounts | The bulk. The result names the count. |
| Students | Checkbox | Selects the row. The bulk bar shows. |
| Student form | Save | Validates and saves. |
| Import | Choose file | Opens the file picker. |
| Import | Drop zone | Takes a CSV. |
| Import | Preview | Shows the valid rows and the error rows. |
| Import | Save valid rows | Creates the valid rows. |
| Import | Download the error file | Saves the CSV of the failed rows. |
| Staff accounts | Invite | Opens the invitation form. |
| Staff accounts | Deactivate | The confirmation with a reason. |
| Invitation | Send | Sends the email. |
| Matrix | Cell | Toggles the permission. |
| Matrix | Save | Saves the matrix. The last-admin rule. |
| Companies | Row | Opens the company. |
| Company detail | Tab | Switches the account, the documents, and the cases. |
| Company detail | Approve | The confirmation. The employer is told. |
| Company detail | Reject | The dialog with a reason. |
| Company detail | Suspend | The dialog with a reason. |
| Company detail | Reinstate | The dialog with a reason. |
| Company detail | File | Opens the viewer. |
| Memberships | Approve | The confirmation. The employer is told. |
| Memberships | Reject | The dialog with a reason. |
| Memberships | Revoke | The dialog with a reason. |
| Cases | Assign | The dialog with the auditor. |
| Cases | Reassign | The dialog with the auditor and a reason. |
| Cases | Reopen | The dialog with a reason. |
| Placements | End | The dialog with a reason. |
| Placements | Move | The dialog with the adviser, the date, and a reason. |
| Placements | Tab | Switches the record, the evaluation, and the completion. |
| Placements | Reopen evaluation | The dialog with a reason. |
| Placements | Override completion | The dialog with a reason. |
| Audit | Filter | Narrows the rows. |
| Audit | Target | Opens the record. |
| Reports hub | Card | Opens the report. |
| Reports hub | Export | Starts the export. |
| Report detail | Filter | Narrows the rows. |
| Report detail | Sort | Toggles the column. |
| Report detail | Export | Starts the export. |
| Archive | Filter | Narrows the rows. |
| Archive | Row | Opens the record read-only. |
| Data requests | Approve | The dialog with the action taken. |
| Data requests | Reject | The dialog with a reason. |
| Courses | Hours field | Edits the value. The field shows the unit. |
| Courses | Save | Validates and saves. The audit row shows. |

## 4. Destructive actions

| Action | Confirmation | Reason | After |
| --- | --- | --- | --- |
| Set a term active | "Set this term active? The current term closes." | No | The term is active. The old term closes. |
| Close a term | "Close this term? No new placement can start." | No | The term is closed. |
| Change the adviser | "Change the adviser? The new adviser sees the students." | No | The adviser changes. The audit row shows. |
| Remove a holiday | "Remove this holiday? The day counts as a school day again." | No | The holiday is gone. The undo bar stays 10 s. |
| Deactivate an account | "Deactivate this account? The person cannot sign in." | Yes | The account is inactive. The person is told. |
| Reject a company | "Reject this company? The employer sees the reason." | Yes | The company is rejected. The employer is told. |
| Suspend a company | "Suspend this company? The employer cannot post." | Yes | The company is suspended. The employer is told. |
| Reject a membership | "Reject this membership? The employer sees the reason." | Yes | The membership is rejected. The employer is told. |
| Revoke a membership | "Revoke this membership? The employer loses the company." | Yes | The membership is revoked. The employer is told. |
| Reopen a case | "Reopen this case? The auditor sees it again." | Yes | The case is reopened. The auditor is told. |
| End a placement | "End this placement? The student loses the time log." | Yes | The placement ends. The student and the employer are told. |
| Move a placement | "Move this placement? The new adviser sees the student." | Yes | The placement moves. The advisers are told. |
| Reopen an evaluation | "Reopen this evaluation? The adviser must submit again." | Yes | The evaluation is reopened. The adviser is told. |
| Override the completion | "Override the completion? The record shows your reason." | Yes | The completion is overridden. The student is told. |
| Reject a data request | "Reject this request? The student sees the reason." | Yes | The request is rejected. The student is told. |

A reason-bound action has no undo. The recovery is a new action with a reason.
The confirmation dialog holds the reason field and the danger button.
The audit row holds the reason.

## 5. Disabled controls

| Control | Reason | How to enable |
| --- | --- | --- |
| Set active | The term is closed. | Create a new term. |
| Close | The term is not active. | Set it active first. |
| Create accounts | The student holds no email. | Add the email in the student form. |
| Save the matrix | The save would lock out every admin. | Keep one admin cell on. |
| Reopen a case | The case is not submitted. | Wait for the auditor. |
| End a placement | The placement is not live. | Open a live placement. |
| Override the completion | The evaluations are missing or the hours are short. | Wait for both evaluations and the hours. |
| Reopen an evaluation | The evaluation is not submitted. | Wait for the submission. |
| Move a placement | The new adviser is not active. | Choose an active adviser. |
| Save the hours | The hours are not a whole number. | Enter a whole number. |

The reason sits next to the control. The reason is not a tooltip.

## 6. Notifications and cross-role feedback

| Event | The admin is told | How |
| --- | --- | --- |
| A company submits a case | Yes | The bell and the Home count |
| A membership request arrives | Yes | The bell and the Home count |
| A data request arrives | Yes | The bell and the Home count |
| A notice fails | Yes | The Home count and the delivery record |
| A placement nears the end | Yes | The Home count |
| An auditor decides a case | Yes | The bell and the case state |

The admin sends a notice to the employer on a company decision.
The admin sends a notice to the student on a placement action.
The bell holds the notice. The record holds the state.

## 7. Bulk work

| Work | Pattern | Partial failure |
| --- | --- | --- |
| Import students | Three steps | "18 of 20 rows created. 2 failed. [Download the error file]" |
| Create accounts | Row selection | "18 of 20 accounts created. 2 rows hold no email." |
| Export a report | One click | "The export started. [Download]" |
| Save the matrix | One click | "Permissions saved." |

## 8. Cross-screen actions

- The bell opens the notice panel.
- The account menu holds Profile, Security, the theme switch, and the sign-out.
- The sign-out asks "Sign out? Your draft is kept for 10 minutes." when a form holds data.
- The browser back after a save returns to the list.
- The refresh in a form shows the browser warning. The draft is kept for 10 minutes.
- A second tab holds the same session. A save in one tab shows the conflict in the other.
- The keyboard: Tab moves, Enter opens, Space selects, Esc closes a dialog or a menu.

## 9. Open questions and risks

- Risk: the admin phone write. The desk is the main device. The phone holds the read and the simple action.
- Risk: the import on a phone. The file picker works. The preview holds the cards.
- Risk: the matrix on a phone. One role at a time.
