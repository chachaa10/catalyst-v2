# Employer Workflow and Status Design

Role: Employer
Last updated: 2026-11-25
Status: Earlier design for reference

Use the [current Employer workflows](../../04-employer/03-workflows-and-status-flows.md). Do not use the older company approval, posting gates, or employer OJT review steps below.

## 1. How to read a workflow

- A workflow holds a trigger, the steps, the status changes, and the failure paths.
- Each step names the actor and the system action.
- The "Others told" column names the notice that leaves the system.

## 2. Workflow list

| ID | Workflow | Trigger | Status |
| --- | --- | --- | --- |
| EMP-WD-001 | Company onboarding | A company wants to host a student | Draft |
| EMP-WD-002 | Posting lifecycle | The company holds a valid MOA and accreditation | Draft |
| EMP-WD-003 | Application review and offer | A student applies | Draft |
| EMP-WD-004 | Hours and completion | A placement starts | Draft |

## 3. Workflow detail

### 3.1 EMP-WD-001 Company onboarding

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Registers the account | Checks the email. Sets pending_approval | The admin gets N-ADM-01 |
| 2 | Creates the company or asks to join | Checks the duplicate name and address | The admin gets N-ADM-02 |
| 3 | Uploads the licence, the registration, and the MOA | Checks the type and the size. Stores the files | None |
| 4 | Opens the case | Checks the company, program, term, and evidence | The admin gets the case count |
| 5 | Submits the case | Sets submitted. Writes the audit row | The admin gets the case |
| 6 | The auditor decides | Sets approved or rejected | The employer gets N-EMP-06 |
| 7 | The admin approves the account | Sets active | The employer gets N-EMP-06 |

A rejected case returns after the admin reopens it (BR-081).

### 3.2 EMP-WD-002 Posting lifecycle

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Creates a draft | Checks the nine fields. Hides it from students | None |
| 2 | Publishes | Checks the MOA and the accreditation | None |
| 3 | Edits before the first application | Checks the state. Writes the audit row | None |
| 4 | Closes with a reason | Stops a new application. Keeps the open work | None |
| 5 | Reopens before the deadline | Sets published | None |
| 6 | The deadline passes | Stops a new application | None |

The filled count never passes the slots (BR-075).

### 3.3 EMP-WD-003 Application review and offer

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the application | Shows the name, program, year, resume, and cover letter | None |
| 2 | Moves the state | Sets under_review or shortlisted | The student gets N-STU-01 |
| 3 | Records an interview | Sets interview. Stores the record | The student gets N-STU-01 |
| 4 | Sends an offer | Sets offered. Sets the deadline | The student gets N-STU-02 |
| 5 | The student answers | Sets accepted or declined | The employer gets N-EMP-02 |
| 6 | Withdraws an offer | Sets withdrawn. Returns the application to shortlisted | The student gets N-STU-01 |

An expired offer returns the application to shortlisted (BR-054).

### 3.4 EMP-WD-004 Hours and completion

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Reviews a time entry | Sets approved or rejected | The student gets N-STU-04 |
| 2 | Reads the weekly report | Stores the comment or leaves it empty | None |
| 3 | Submits the evaluation | Locks the employer scores | None |
| 4 | Confirms completion | Sets employer_confirmed | The adviser gets a task |
| 5 | The adviser confirms | Sets completed. Creates the form | The employer gets N-EMP-05. The student gets N-STU-06 |

The employer confirms first (BR-041).

## 4. Status sets and transitions

### Company

| State | Enter | Leave |
| --- | --- | --- |
| pending | The employer submits | The admin approves or rejects |
| approved | The admin approves | The admin suspends |
| rejected | The admin rejects | The employer resubmits |
| suspended | The admin suspends | The admin reinstates |

### Membership

| State | Enter | Leave |
| --- | --- | --- |
| pending | The employer asks to join | The admin approves or rejects |
| active | The admin approves | The admin revokes |
| revoked | The admin revokes | No path |

### Posting

| State | Enter | Leave |
| --- | --- | --- |
| draft | The employer creates it | The employer publishes |
| published | The gate passes | The employer closes, or the deadline passes |
| closed | The employer closes with a reason | The employer reopens before the deadline |

### Application

| State | Enter | Leave |
| --- | --- | --- |
| submitted | The student applies | The employer reviews |
| under_review | The employer opens it | The employer moves it |
| shortlisted | The employer keeps it | The employer moves it |
| interview | The employer records an interview | The employer offers or rejects |
| offered | The employer sends an offer | The student answers |
| accepted | The student accepts | No path |
| rejected | The employer rejects | No path |
| withdrawn | The student withdraws | One reapply is allowed |

### Offer

| State | Enter | Leave |
| --- | --- | --- |
| open | The employer sends it | The student answers, the employer withdraws, or the deadline passes |
| accepted | The student accepts | No path |
| declined | The student declines | No path |
| expired | The deadline passes | No path |
| withdrawn | The employer withdraws | No path |

### Time entry

| State | Enter | Leave |
| --- | --- | --- |
| pending | The student submits | The employer decides |
| approved | The employer approves | No path |
| rejected | The employer rejects | The student edits and submits |

### Evaluation and completion

| Record | State | Enter |
| --- | --- | --- |
| Evaluation | draft | The employer starts |
| Evaluation | submitted | The employer submits |
| Completion | pending | Both evaluations exist |
| Completion | employer_confirmed | The employer confirms |
| Completion | completed | The adviser confirms |

## 5. Failure paths

| Failure | Effect | Recovery |
| --- | --- | --- |
| A duplicate company | The new account blocks | The employer joins the existing company |
| The auditor rejects the case | No accreditation | The admin reopens the case. The employer edits the evidence |
| A posting has no valid MOA | The publish blocks | The employer completes the evidence |
| An edit after the first application | The save blocks | The employer closes the posting and opens a new one |
| The membership is revoked | The employer loses the placement | The admin ends the placement |
| The supervisor leaves | The placement holds a name | The employer names a new supervisor |
| The admin rejects the account twice | The account returns to pending | The employer corrects the data |
| The offer expires | The application returns to shortlisted | The employer sends a new offer |
| The employer withdraws an offer | The slot frees | The employer reviews the shortlist |
