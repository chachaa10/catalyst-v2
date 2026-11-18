# Student Interaction Specification

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes what each element does when the student uses it.
The shared rules live in Part A. This file holds the student behavior.
The feedback text lives in the action feedback register.

## 2. Shared list behavior

- A card opens the record.
- The search waits 300 ms.
- A filter narrows the list and updates the count.
- The back returns with the filter.
- The card holds the title, the company, and the deadline.
- The phone holds one column.

## 3. Screen interaction table

| Screen | Element | Behavior |
| --- | --- | --- |
| Home | Next step card | Opens the record that needs the step. |
| Home | Hours ring | Opens the progress. |
| Home | Notice | Opens the announcement. |
| Postings | Card | Opens the posting. |
| Postings | Search | Waits 300 ms. |
| Postings | Filter | Narrows the list. |
| Posting detail | "Apply" | Opens the apply form. |
| Apply form | "Choose a PDF" | Opens the phone file picker. |
| Apply form | Consent | Toggles the consent. |
| Apply form | "Submit application" | Sends the application. |
| Applications | Card | Opens the application. |
| Application detail | "Accept" | The confirmation. |
| Application detail | "Decline" | The confirmation. |
| Application detail | "Withdraw" | The dialog. |
| Placement | "Log the time" | Opens the time entry form. |
| Placement | "Upload the report" | Opens the report upload. |
| Time entry | "Save the entry" | Saves the entry. |
| Report upload | "Choose a PDF" | Opens the file picker. |
| Report upload | "Upload report" | Uploads the file. |
| Announcements | Row | Opens the body. |
| Progress | None | Read-only. |
| Data request | "Send request" | Sends the request. |
| Program change | "Send request" | Sends the request. |

## 4. Destructive actions

| Action | Confirmation | Reason | After |
| --- | --- | --- | --- |
| Withdraw an application | "Withdraw this application? The employer sees it." | No | The application is withdrawn. The employer is told. |
| Decline an offer | "Decline this offer? The employer sees it." | Optional | The offer is declined. The employer is told. |
| Apply again | "Apply again? The employer sees a new application." | No | A new application. The old stays. |

The withdrawal has no undo. The student can apply again once.
The decline has no undo.

## 5. Disabled controls

| Control | Reason | How to enable |
| --- | --- | --- |
| Apply | A live placement, a duplicate, or the eligibility. | "You already hold a live placement." |
| Accept or decline | The offer expired. | "The offer expired." |
| Save the time entry | The date is outside the placement, an overlap, or 16 h. | "The date is outside the placement." |
| Upload the report | The week is not open. | "The week is not open." |
| Program change | A live placement. | "A live placement blocks the change." |

The reason sits next to the control.

## 6. Notifications and cross-role feedback

| Event | The student is told | How |
| --- | --- | --- |
| The employer sends an offer | Yes | The bell and the email |
| The adviser decides the report | Yes | The bell and the email |
| The completion is confirmed | Yes | The bell and the email |
| The adviser posts an announcement | Yes | The board and the email |
| The application state changes | Yes | The bell and the application state |

## 7. Bulk work

None.

## 8. Cross-screen actions

- The bottom bar holds Home, Postings, Placement, Notices, and More.
- The bell opens the notice panel.
- The back returns to the list with the filter.
- The refresh in a form shows the browser warning. The draft is kept.
- A second tab holds the same session. A save in one tab shows the conflict in the other.
- The file picker opens the phone files.

## 9. Open questions and risks

- Risk: the 10 MB upload on a slow link. The progress bar and the retry hold it.
- Risk: the applications sit under "More". The Home next step links to the offer.
- Risk: the late report. The upload shows "Late" and the adviser sees it.
