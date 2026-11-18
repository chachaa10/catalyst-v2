# Student Workflows and Status Flows

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a workflow

- A workflow holds a goal, an actor, a trigger, and numbered steps.
- Each step names the actor that acts.
- A status flow names each state and the event that moves the record.
- A failure path names what can go wrong and who repairs it.

## 2. Workflow index

| ID | Workflow | Status |
| --- | --- | --- |
| [STU-WF-001](#stu-wf-001-apply-and-answer-an-offer) | Apply and answer an offer | Draft |
| [STU-WF-002](#stu-wf-002-log-hours-and-report-the-week) | Log hours and report the week | Draft |

## 3. Workflows

### STU-WF-001 Apply and answer an offer

Goal: Move one student from a posting to a live placement.

Actor: Student. Other actors: Employer, Admin.

Trigger: The student finds a published posting for the own program and the active term.

Steps:

1. The student signs in with the student ID.
2. The student reads the posting.
3. The student uploads a resume and a cover letter.
4. The system checks the four eligibility facts (BR-052).
5. The application enters the submitted state.
6. The employer moves the application through the review states.
7. The employer sends an offer with a deadline.
8. The student accepts or declines.
9. Acceptance creates the placement. It also withdraws every other open application (BR-055).
10. A decline frees the slot and closes the application.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| An eligibility fact fails | The apply action is blocked | The screen names the failed fact |
| The student holds a live placement | The apply action is blocked | The admin ends the placement first (ADM-D-019) |
| The deadline passes | The offer expires | The application returns to the shortlist (BR-054) |
| The student withdraws after acceptance | The withdrawal is blocked | The admin ends the placement with a reason (ADM-D-019) |

### STU-WF-002 Log hours and report the week

Goal: Turn worked hours into approved minutes.

Actor: Student. Other actors: Employer, Adviser.

Trigger: The student finishes a work day.

Steps:

1. The student logs a time entry with the five fields (BR-059).
2. The system blocks an overlap and a day over 16 hours (BR-060).
3. The entry waits for the employer decision.
4. The employer approves or rejects the entry.
5. The week ends on Sunday.
6. The student uploads the weekly report from Monday to the next Sunday (BR-061).
7. The adviser decides the report.
8. The approved minutes count toward the course total.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| An entry overlaps another | The save is blocked | The student corrects the time |
| A day passes 16 hours | The save is blocked | The student corrects the entry |
| The employer rejects an entry | The entry returns to the student | The student corrects and resubmits |
| The report arrives late | It shows as late | The adviser still decides (BR-061) |
| A week has no report | The hours stay unapproved | The week stays missing (ADV-D-012) |

## 4. Status sets and transitions

### Application

| State | Meaning | Enter |
| --- | --- | --- |
| submitted | The employer has the application | The student applies |
| under_review | The employer reads it | The employer moves it |
| shortlisted | The employer keeps it in view | The employer moves it |
| interview | The employer schedules an interview | The employer moves it |
| offered | The employer sends an offer | The employer sends the offer |
| accepted | The student takes the offer | The student accepts, and the other open applications withdraw |
| rejected | The employer rejects it | The employer moves it |
| withdrawn | The student stops it | The student withdraws before acceptance |

### Offer

| State | Meaning | Enter |
| --- | --- | --- |
| open | The student has time to answer | The employer sends the offer |
| accepted | The placement starts | The student accepts |
| declined | The student refuses | The student declines |
| expired | The deadline passed | The deadline passes |
| withdrawn | The employer stops it | The employer withdraws with a reason |

### Time entry

| State | Meaning | Enter |
| --- | --- | --- |
| draft | The student prepares the entry | The student starts |
| pending | The employer has the entry | The student submits |
| approved | The minutes count | The employer approves |
| rejected | The student corrects it | The employer rejects |

Draft: the state names follow the archive.

### Weekly report

| State | Meaning | Enter |
| --- | --- | --- |
| submitted | The adviser has the report | The student uploads |
| approved | The week is closed | The adviser approves |
| rejected | The student uploads a revision | The adviser rejects |
| superseded | The old revision stays | A new revision replaces it |

## 5. Failure paths per workflow

- STU-WF-001: see the failure table in section 3.
- STU-WF-002: see the failure table in section 3.

## 6. Open questions

None.
