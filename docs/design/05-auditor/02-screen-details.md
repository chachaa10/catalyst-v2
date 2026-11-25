# Company Auditor Screen Details

Role: Company Auditor
Last updated: 2026-11-18
Status: Draft

## 1. How to read a screen

- Each row holds the information, the actions, and the four states.
- The auditor can read evidence in assigned and unclaimed Review Requests. Only the owner can decide.
- The case detail shows no student data.

## 2. Screens

| ID | Information | Actions | Empty | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| AUD-SC-001 Case queue | Company, program, term, state, age, assigned auditor | Open, claim an unassigned request | "No case waits." | Table skeleton | "The queue did not load." Retry | The rows show. The oldest case is first |
| AUD-SC-002 Case detail | Company data, licence, registration, MOA, program, term, case state | Open a file, declare a conflict, decide | "The case is not found." | Panel skeleton | "The case did not load." Retry | The evidence shows. The decision button shows |
| AUD-SC-003 Decision form | Decision, reason, failed item | Approve, reject | Blank form | Form skeleton | Field errors stay | The decision shows. The case leaves the queue |
| AUD-SC-004 Conflict declaration | Link, note | Save | Blank form | Form skeleton | Field errors stay | "The case leaves your queue." |
| AUD-SC-005 Compliance report | Company, program, term, case state, auditor, MOA end, accreditation end, posting count | Filter, export | "No row for this filter." | Table skeleton | "The report did not load." Retry | The rows show. The export starts |

The case detail shows the evidence files. A file opens with a 5-minute link.
The decision form needs a reason for approve and reject. A rejection names the failed item (AUD-DD-001).
The conflict declaration removes the case from the queue and sends a request to the admin.
An authorized auditor can claim an unassigned Review Request at any time.
