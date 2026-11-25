# Admin Workflow and Status Design

Role: Admin
Last updated: 2026-11-18
Status: Earlier design for reference

Use the [current Admin workflows](../../01-admin/03-workflows-and-status-flows.md). The earlier steps below do not grant recruitment approval, adviser decisions, or individual OJT progress access.

## 1. How to read a workflow

- A workflow holds a trigger, the steps, the status changes, and the failure paths.
- Each step names the actor and the system action.
- The "Others told" column names the notice that leaves the system.

## 2. Workflow list

| ID | Workflow | Trigger | Status |
| --- | --- | --- | --- |
| ADM-WD-001 | Term setup and close | The school sets a new term | Draft |
| ADM-WD-002 | Company account review | The employer submits a company | Draft |
| ADM-WD-003 | Override path | An exception needs an admin action | Draft |
| ADM-WD-004 | Case assignment | An employer submits a case | Draft |

## 3. Workflow detail

### 3.1 ADM-WD-001 Term setup and close

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Creates the term | Sets the planned state. Writes the audit row | None |
| 2 | Creates the section | Checks the code and the program OJT year | None |
| 3 | Adds the section course | Checks the section year and the adviser | The adviser gets no notice yet |
| 4 | Enters the holidays | Checks the date inside the term | None |
| 5 | Imports the students | Creates the records and the enrollments. No account | None |
| 6 | Creates the student accounts | Generates a password for each student. Sends one invitation for each | The student gets the invitation |
| 7 | Sets the term to active | Checks one active term. Opens the posting gate | None |
| 8 | Closes the term | Blocks a new posting, application, and placement. Keeps the live work open | None |

A closed term has no reopen path (ADM-DD-002).

### 3.2 ADM-WD-002 Company account review

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the company | Shows the data, the documents, the membership, and the cases | None |
| 2 | Approves or rejects | Checks the duplicate name and address. Sets the state | The employer gets the account decision |
| 3 | Suspends an approved company | Sets the state. Stops a new posting, application, and offer. Cancels an open offer and application | The employer gets the account decision |
| 4 | Reinstates a suspended company | Sets the state to approved | The employer gets the account decision |

The admin does not decide a MOA, a company document, or an accreditation (BR-002).

### 3.3 ADM-WD-003 Override path

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the record | Shows the normal guard | None |
| 2 | Chooses the override | Checks the guard and the reason | None |
| 3 | Confirms | Writes the state change and the audit row | The affected role gets a notice |
| 4 | The record reopens | The role acts again | None |

The completion override needs both evaluations and the approved hours (BR-022).

### 3.4 ADM-WD-004 Case assignment

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the case list | Shows the submitted cases and the age | None |
| 2 | Assigns an auditor | Sets the auditor. Writes the audit row | The auditor gets the new case notice |
| 3 | Reassigns a case | Needs a reason. The old auditor loses access | The new auditor gets the notice. The old auditor gets no case detail |
| 4 | Reopens a rejected case | Sets the case to submitted. Keeps the reason | The employer gets the case notice |

After 2 school days, any auditor can claim an unassigned case (BR-089).

## 4. Status sets and transitions

### Term

| State | Enter | Leave |
| --- | --- | --- |
| planned | The admin creates the term | The admin sets it active |
| active | No other term is active | The admin closes it |
| closed | The admin closes it | No path |

### Company

| State | Enter | Leave |
| --- | --- | --- |
| pending | The employer submits or resubmits | The admin approves or rejects |
| approved | The admin approves or reinstates | The admin suspends |
| rejected | The admin rejects with a reason | The employer resubmits |
| suspended | The admin suspends with a reason | The admin reinstates |

### Membership

| State | Enter | Leave |
| --- | --- | --- |
| pending | The employer asks to join | The admin approves or rejects |
| active | The admin approves | The admin revokes |
| revoked | The admin revokes with a reason | No path |

### Placement

| State | Enter | Leave |
| --- | --- | --- |
| live | The student accepts an offer | The admin ends it, or the employer and adviser complete it |
| ended | The admin ends it with a reason | No path |
| completed | The adviser confirms | No path |

### Case

| State | Enter | Leave |
| --- | --- | --- |
| draft | The employer opens the case | The employer submits |
| submitted | The employer submits | The auditor decides, or the term ends |
| approved | The auditor approves | The term ends |
| rejected | The auditor rejects | The admin reopens |
| closed_unapproved | The term ends before the decision | No path |

### Evaluation and completion

| Record | State | Enter |
| --- | --- | --- |
| Evaluation | draft | The evaluator starts |
| Evaluation | submitted | The evaluator submits |
| Evaluation | draft (reopened) | The admin reopens with a reason |
| Completion | pending | Both evaluations exist |
| Completion | employer_confirmed | The employer confirms |
| Completion | completed | The adviser confirms |

### Data request

| State | Enter | Leave |
| --- | --- | --- |
| submitted | The student submits | The admin decides |
| approved | The admin approves with a reason | No path |
| rejected | The admin rejects with a reason | No path |

## 5. Failure paths

| Failure | Effect | Recovery |
| --- | --- | --- |
| A duplicate student ID in the import | The row fails | Fix the row and import again |
| The term closes with short hours | The live placement keeps the hours and the reports | The student logs the hours and the employer approves |
| An adviser leaves mid-term | The placement holds an inactive adviser | Move each placement with a reason |
| Both admins lose access | No admin action is possible | Run the setup command |
| A second term is set active | The save blocks | Close the current term first |
| The completion guard fails | The override blocks | Complete the missing evaluation or hours |
| The permission save locks out the admins | The save blocks | Keep one admin with the account and permission actions |
| The case term ends | The case closes unapproved | The employer opens a new case |
