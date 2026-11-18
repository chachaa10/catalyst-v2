# Employer Interaction Specification

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes what each element does when the employer uses it.
The shared rules live in Part A. This file holds the employer behavior.
The feedback text lives in the action feedback register.

## 2. Shared list behavior

- A row opens the record.
- The search waits 300 ms.
- A filter narrows the list and updates the count.
- The back returns with the filter.
- The table becomes a card on the phone.

## 3. Screen interaction table

| Screen | Element | Behavior |
| --- | --- | --- |
| Home | Work card | Opens the list with the state filter. |
| Home | Company state | Opens the company. |
| Company profile | "Edit" | Opens the company form. |
| Membership | Company | Opens the company list. |
| Membership | "Send request" | Sends the request. |
| Documents | "Upload" | Opens the file picker. |
| Case | "Submit" | Sends the case. |
| Postings | "Create" | Opens the posting form. |
| Postings | Row | Opens the posting detail. |
| Posting form | "Save draft" | Saves the draft. |
| Posting form | "Publish" | The confirmation. |
| Posting detail | "Close" | The dialog with a reason. |
| Posting detail | "Reopen" | The dialog. |
| Applications | Row | Opens the application. |
| Application detail | "Interview" | Opens the interview form. |
| Application detail | "Send offer" | Opens the offer form. |
| Application detail | "Reject" | The dialog with a reason. |
| Interview form | "Save" | Saves the interview. |
| Offer form | "Send offer" | Sends the offer. |
| Offer form | "Withdraw" | The dialog with a reason. |
| Placements | Row | Opens the placement. |
| Placement detail | Tab | The time entries, the report, the evaluation, and the completion. |
| Time entry decision | "Approve" | The confirmation. |
| Time entry decision | "Reject" | The dialog with a reason. |
| Report comment | "Save" | Saves the comment. |
| Evaluation | "Submit" | The confirmation. |
| Completion | "Confirm" | The confirmation. |
| Company report | "Export" | Starts the export. |

## 4. Destructive actions

| Action | Confirmation | Reason | After |
| --- | --- | --- | --- |
| Close a posting | "Close this posting? The students no longer see it." | Yes | The posting is closed. The students are told. |
| Reject an application | "Reject this application? The student sees the reason." | Yes | The application is rejected. The student is told. |
| Withdraw an offer | "Withdraw this offer? The student sees the reason." | Yes | The offer is withdrawn. The student is told. |
| Reject a time entry | "Reject this entry? The student sees the reason." | Yes | The entry is rejected. The student is told. |
| Confirm the completion | "Confirm the completion? The adviser confirms next." | No | The completion waits for the adviser. |

No undo. The recovery is a new action with a reason.

## 5. Disabled controls

| Control | Reason | How to enable |
| --- | --- | --- |
| Publish | The MOA or the accreditation is not valid. | "The MOA is not valid." |
| Edit the posting | The first application arrived. | "The posting holds an application." |
| Confirm the completion | The evaluation is missing. | "Submit the evaluation first." |
| Send an offer | The deadline is in the past. | "Choose a later deadline." |
| Join a company | The employer holds an active membership. | "You hold an active membership." |

The reason sits next to the control.

## 6. Notifications and cross-role feedback

| Event | The employer is told | How |
| --- | --- | --- |
| The student applies | Yes | The bell and the email |
| The student accepts the offer | Yes | The bell and the email |
| The student logs the time | Yes | The bell and the email |
| The adviser decides the report | Yes | The bell and the email |
| The completion is confirmed | Yes | The bell and the email |

## 7. Bulk work

None. Each application and each time entry takes one decision.

## 8. Cross-screen actions

- The bottom bar holds Home, Postings, Applications, Company, and More.
- The bell opens the notice panel.
- The back returns to the list with the filter.
- The refresh in a form shows the browser warning. The draft is kept.
- A second tab holds the same session. A save in one tab shows the conflict in the other.

## 9. Open questions and risks

- Open: the phone decision. The decision bar stays at the bottom.
- Risk: the posting edit after the first application. The edit disables.
- Risk: the waiting page. The employer sees the case link only.
