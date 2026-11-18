# Company Auditor Forms and Validation

Role: Company Auditor
Last updated: 2026-11-18
Status: Draft

## 1. How to read a form

- A field holds a name, a rule, and one error message.
- A needed field shows a star.
- The save keeps the entered data on a field error.

## 2. Form list

| ID | Form | Fields | Rules | Errors |
| --- | --- | --- | --- | --- |
| AUD-FM-001 | Decision | Decision, reason, failed item | Reason 10 to 500 characters. A rejection names one failed item: licence, registration, MOA, program, or term | "The reason is needed." "Name the failed item." |
| AUD-FM-002 | Conflict declaration | Link, note | Link 10 to 500 characters. The note is optional, at most 500 characters | "Describe the link." |
| AUD-FM-003 | Claim | Confirmation | The case is unassigned. At least 2 school days passed | "The case is already claimed." "The case needs 2 school days." |

## 3. Cross-field rules

- A decision needs an assigned case in the submitted state.
- A rejection needs the failed item.
- An approval starts the accreditation at the decision time and ends at the term end.
- A conflict declaration removes the case before the decision.

## 4. Duplicate rules

- One decision for each case.
- One conflict declaration for each case and auditor.
- One claim for each case.

## 5. Save and cancel

- Save checks the fields, then the case state, then the assignment.
- A field error keeps the form and the data.
- A success returns to the queue with a toast.
- A decision writes one audit row.
- A conflict declaration writes one audit row.
