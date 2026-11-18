# Auditor Interaction Specification

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes what each element does when the auditor uses it.
The shared rules live in Part A. This file holds the auditor behavior.

## 2. Screen interaction table

| Screen | Element | Behavior |
| --- | --- | --- |
| Case queue | Row | Opens the case detail. |
| Case queue | "Claim" | Claims the case. |
| Case queue | Filter | Narrows the list. |
| Case detail | Evidence file | Opens the file. |
| Case detail | "Approve" | Opens the decision form. |
| Case detail | "Reject" | Opens the decision form with the reject choice. |
| Case detail | "Declare a conflict" | Opens the conflict declaration. |
| Decision form | "Submit decision" | Sends the decision. |
| Conflict declaration | "Declare" | Sends the conflict. |
| Compliance report | Filter | Narrows the list. |
| Compliance report | "Export" | Starts the export. |

## 3. Destructive actions

| Action | Confirmation | Reason | After |
| --- | --- | --- | --- |
| Reject the case | "Reject this case? The employer sees the failed item." | Yes | The case is rejected. The employer is told. |
| Declare a conflict | "Declare a conflict? The case returns to the queue." | Yes | The case returns. The admin sees the conflict. |

No undo. The recovery is a new decision or a new assignment.

## 4. Disabled controls

| Control | Reason | How to enable |
| --- | --- | --- |
| Decide | The case is not assigned. | "Claim the case first." |
| Claim | The case needs 2 school days. | "The case needs 2 school days." |
| Approve | The evidence is incomplete. | "The evidence is incomplete." |
| Reject | The failed item is missing. | "Name the failed item." |

## 5. Notifications and cross-role feedback

| Event | The auditor is told | How |
| --- | --- | --- |
| A case arrives | Yes | The bell and the email |
| A case is claimed by another | Yes | The queue refresh |
| The employer adds the evidence | Yes | The bell |
| The report expires | Yes | The bell and the email |

## 6. Bulk work

None. Each case takes one decision.

## 7. Cross-screen actions

- The queue is the home.
- The back returns to the queue.
- A deep link checks the assignment.

## 8. Open questions and risks

- Open: the conflict on a claimed case. The case returns to the queue.
- Risk: the evidence file. A large file shows the progress.
