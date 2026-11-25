# Company Auditor Workflow and Status Design

Role: Company Auditor
Last updated: 2026-11-18
Status: Earlier design for reference

Use the [current Company Auditor workflows](../../05-auditor/03-workflows-and-status-flows.md). The first release uses separate company and representative Review Requests, not MOA or accreditation decisions.

## 1. How to read a workflow

- A workflow holds a trigger, the steps, the status changes, and the failure paths.
- Each step names the actor and the system action.
- The "Others told" column names the notice that leaves the system.

## 2. Workflow list

| ID | Workflow | Trigger | Status |
| --- | --- | --- | --- |
| AUD-WD-001 | Case review | The employer submits a case | Draft |

## 3. Workflow detail

### 3.1 AUD-WD-001 Case review

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the case | Checks the assignment. Shows the company, the program, the term, and the evidence | None |
| 2 | Reads the evidence | Opens a file with a 5-minute link | None |
| 3 | Decides | Checks the reason. A rejection names the failed item | The employer gets N-EMP-06 |
| 4 | Approves | Sets approved. Starts the accreditation. Ends it at the term end | The employer gets N-EMP-06 |
| 5 | Rejects | Sets rejected with the failed item | The employer gets N-EMP-06 |
| 6 | Declares a conflict | Removes the case from the queue. Asks the admin to reassign | The admin gets the conflict |

After 2 school days, any auditor can claim an unassigned case (BR-089).

## 4. Status sets and transitions

### Verification case

| State | Enter | Leave |
| --- | --- | --- |
| draft | The employer opens the case | The employer submits |
| submitted | The employer submits | The auditor decides, or the term ends |
| approved | The auditor approves | The term ends |
| rejected | The auditor rejects | The admin reopens |
| closed_unapproved | The term ends before the decision | No path |

### Accreditation

| State | Enter | Leave |
| --- | --- | --- |
| active | The auditor approves | The term end |
| expired | The term end passes | No path |

## 5. Failure paths

| Failure | Effect | Recovery |
| --- | --- | --- |
| No auditor holds the case | The case waits | The admin assigns, or an auditor claims after 2 school days |
| A file fails the type check | The auditor cannot read it | The employer uploads the file again |
| The auditor rejects the case | No accreditation | The admin reopens the case. The employer edits the evidence |
| The term ends before the decision | The case closes unapproved | The employer opens a new case |
| The auditor has a link to the company | The decision has a bias risk | The auditor declares the link. The admin reassigns |
| Two auditors claim the same case | One claim can overwrite the other | The first claim wins. The second sees "The case is already claimed." |
