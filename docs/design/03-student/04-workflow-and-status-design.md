# Student Workflow and Status Design

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. How to read a workflow

- A workflow holds a trigger, the steps, the status changes, and the failure paths.
- Each step names the actor and the system action.
- The "Others told" column names the notice that leaves the system.

## 2. Workflow list

| ID | Workflow | Trigger | Status |
| --- | --- | --- | --- |
| STU-WD-001 | Apply and answer an offer | The student finds a posting | Draft |
| STU-WD-002 | Log hours and report the week | The student works a day | Draft |

## 3. Workflow detail

### 3.1 STU-WD-001 Apply and answer an offer

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Opens the posting | Checks the program, the term, and the deadline | None |
| 2 | Uploads the resume and the cover letter | Checks the type and the size. Stores the files | None |
| 3 | Accepts the consent | Stores the consent time | None |
| 4 | Sends the application | Checks the four facts. Sets submitted. Writes the audit row | The employer gets N-EMP-01 |
| 5 | The employer reviews | Moves the state | The student gets N-STU-01 |
| 6 | The employer sends an offer | Sets the offer open and the deadline | The student gets N-STU-02 |
| 7 | The student accepts | Sets accepted. Creates the placement. Withdraws every other open application | The employer gets N-EMP-02 |
| 8 | The student declines | Sets declined. Frees the slot | The employer gets N-EMP-02 |

A decline closes the application. The student can apply to another posting.

### 3.2 STU-WD-002 Log hours and report the week

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | Logs a time entry | Checks the overlap and the 16-hour day. Sets pending | The employer gets N-EMP-03 |
| 2 | The employer decides | Sets approved or rejected | The student gets N-STU-04 |
| 3 | The week ends on Sunday | Opens the report window on Monday | None |
| 4 | Uploads the report | Checks the PDF and the size. Sets submitted. Marks a late upload | The employer gets N-EMP-04. The adviser gets N-ADV-01 |
| 5 | The adviser decides | Sets approved or rejected | The student gets N-STU-05 |
| 6 | The minutes count | Adds the approved minutes to the placement | None |

A week with no report keeps the hours unapproved (BR-042).

## 4. Status sets and transitions

### Application

| State | Enter | Leave |
| --- | --- | --- |
| submitted | The student applies | The employer reviews |
| under_review | The employer opens it | The employer moves it |
| shortlisted | The employer keeps it | The employer moves it |
| interview | The employer schedules | The employer offers or rejects |
| offered | The employer sends an offer | The student answers |
| accepted | The student accepts | No path |
| rejected | The employer rejects | No path |
| withdrawn | The student withdraws before acceptance | One reapply is allowed |

### Offer

| State | Enter | Leave |
| --- | --- | --- |
| open | The employer sends it | The student answers, or the deadline passes |
| accepted | The student accepts | No path |
| declined | The student declines | No path |
| expired | The deadline passes | No path |
| withdrawn | The employer withdraws | No path |

### Time entry

| State | Enter | Leave |
| --- | --- | --- |
| draft | The student starts | The student submits |
| pending | The student submits | The employer decides |
| approved | The employer approves | No path |
| rejected | The employer rejects | The student edits and submits |

### Weekly report

| State | Enter | Leave |
| --- | --- | --- |
| submitted | The student uploads | The adviser decides |
| approved | The adviser approves | A late entry opens a revision |
| rejected | The adviser rejects | The student uploads a revision |
| superseded | A new revision replaces it | No path |

### Placement

| State | Enter | Leave |
| --- | --- | --- |
| live | The student accepts an offer | The admin ends it, or the parties complete it |
| ended | The admin ends it | No path |
| completed | The adviser confirms | No path |

## 5. Failure paths

| Failure | Effect | Recovery |
| --- | --- | --- |
| An eligibility fact fails | The apply blocks | The screen names the failed fact |
| The student holds a live placement | The apply blocks | The admin ends the placement |
| The offer deadline passes | The offer expires | The application returns to the shortlist |
| The student withdraws after acceptance | The withdraw blocks | The admin ends the placement with a reason |
| A time entry overlaps | The save blocks | The student corrects the time |
| A day passes 16 hours | The save blocks | The student corrects the entry |
| The employer rejects an entry | The entry returns | The student corrects and submits |
| The report arrives late | It shows as late | The adviser still decides |
| A week has no report | The hours stay unapproved | The week stays missing |
| The upload connection drops | No file row is created | The student uploads again |
