# OJT Adviser Forms and Validation

Role: OJT Adviser
Last updated: 2026-11-18
Status: Draft

## 1. How to read a form

- A field holds a name, a rule, and one error message.
- A needed field shows a star.
- A field error shows under the field.
- The save keeps the entered data on a field error.

## 2. Form list

| ID | Form | Fields | Rules | Errors |
| --- | --- | --- | --- | --- |
| ADV-FM-001 | Report decision | Decision, reason | Approve or reject. Reason needed on reject, 10 to 500 characters | "The reason is needed." |
| ADV-FM-002 | Evaluation | Five scores, comment | Each score 1 to 5. The comment is optional, at most 1,000 characters | "Enter a score for each criterion." "The score is between 1 and 5." |
| ADV-FM-003 | Completion confirm | Note | The employer confirmed first. The note is optional, at most 500 characters | "The employer has not confirmed." |
| ADV-FM-004 | Announcement | Title, body, end date | Title 3 to 100. Body 1 to 2,000. End date optional, not before today, not after the placement end | "Enter a title." "Enter a message." "The end date is before today." |

## 3. Cross-field rules

- A report decision needs the week end date in the past.
- A rejection needs a reason.
- The evaluation needs all five scores.
- The completion confirm needs the employer confirmation.
- An announcement reaches the section courses assigned to the adviser at the post time (ADV-DD-001).

## 4. Duplicate rules

- One evaluation for each placement and the adviser role.
- One decision for each weekly report revision.
- One completion confirmation for each placement.
- An announcement has no duplicate rule. The adviser can post two messages.

## 5. Save and cancel

- Save checks the fields, then the rule, then the permission.
- A field error keeps the form and the data.
- A success returns to the queue or the list.
- A report decision writes one audit row.
- An announcement save writes one audit row.
