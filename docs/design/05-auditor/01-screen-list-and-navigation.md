# Company Auditor Screen List and Navigation

Role: Company Auditor
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- A screen holds one purpose and one main action.
- The auditor reads assigned requests and can open company evidence in unclaimed requests. Only the owner can decide.
- The auditor reads no student data.

## 2. Screen list

| ID | Screen | Purpose | Main data | Permission |
| --- | --- | --- | --- | --- |
| AUD-SC-001 | Case queue | Show the assigned cases and the claim path | Company, program, term, state, age | case: read |
| AUD-SC-002 | Case detail | Read the evidence and the company | Company data, licence, registration, MOA, program, term | case: read |
| AUD-SC-003 | Decision form | Approve or reject with a reason | Decision, reason, failed item | case: decide |
| AUD-SC-004 | Conflict declaration | Declare a link to the company | Link, note | case: read |
| AUD-SC-005 | Compliance report | Read the assigned cases and the expiry | Case, status, expiry | report: read, export |

## 3. Navigation map

```mermaid
flowchart TD
  QUEUE[Case queue] --> CASE[Case detail]
  CASE --> DECISION[Decision form]
  CASE --> CONFLICT[Conflict declaration]
  QUEUE --> CLAIM[Claim a case]
  QUEUE --> REPORT[Compliance report]
```

## 4. Entry points and exits

- The queue is the entry point after sign-in.
- The queue shows assigned and unclaimed Review Requests. An authorized auditor can claim an unclaimed request at any time.
- The case detail opens the decision form.
- A conflict declaration returns to the queue and removes the case.
- A decision returns to the queue with the next case.
- A deep link checks the case assignment.

## 5. Parked items

- A bulk decision. Each case takes one decision.
- A student record view. The auditor holds no access.
- A company edit. The auditor decides the evidence only.
