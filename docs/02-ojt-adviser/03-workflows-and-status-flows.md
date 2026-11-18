# OJT Adviser Workflows and Status Flows

Role: OJT Adviser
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
| [ADV-WF-001](#adv-wf-001-weekly-report-review) | Weekly report review | Draft |
| [ADV-WF-002](#adv-wf-002-evaluation-and-completion) | Evaluation and completion | Draft |
| [ADV-WF-003](#adv-wf-003-announcement) | Announcement | Draft |

## 3. Workflows

### ADV-WF-001 Weekly report review

Goal: Give each week of work one adviser decision.

Actor: OJT Adviser. Other actors: Student, Employer.

Trigger: The student uploads the weekly report after the week ends.

Steps:

1. The student uploads the report for one week.
2. The report enters the submitted state.
3. The employer reads the report and can comment.
4. The adviser reads the report and the comment.
5. The adviser approves or rejects.
6. A rejection returns the week to the student for a new revision (ADV-D-004).
7. An approval closes the week. The approved minutes count toward completion.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The employer does not comment | The adviser decides without a comment | The adviser approves and the report shows a note (ADV-D-003) |
| The adviser rejects | The week returns to the student | The student uploads a new revision (ADV-D-004) |
| The admin moves the placement | The old adviser loses access | The new adviser of record decides (ADV-D-002) |
| A late time entry lands after approval | The approved minutes change | A new revision recomputes the minutes (ADV-D-006) |

### ADV-WF-002 Evaluation and completion

Goal: Close a placement with two evaluations and two confirmations.

Actor: OJT Adviser. Other actors: Employer, Student, Admin.

Trigger: The placement reaches the end date or the approved minutes reach the course total.

Steps:

1. The employer submits one evaluation with five scores.
2. The adviser submits one evaluation with five scores.
3. The employer confirms completion.
4. The adviser confirms completion.
5. The system creates the completion form.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| An evaluation is missing | The completion blocks | The missing role submits the evaluation |
| The employer has not confirmed | The adviser cannot confirm | The employer confirms first (BR-041) |
| A score is wrong after submission | The evaluation is locked | The admin reopens it with a reason (ADM-D-019) |
| The adviser leaves before the confirmation | The placement holds an inactive adviser | The admin moves the placement (ADM-D-010) |

### ADV-WF-003 Announcement

Goal: Tell the assigned students one message and keep the record.

Actor: OJT Adviser. Other actor: Student.

Trigger: The adviser has a message for the assigned students.

Steps:

1. The adviser writes a title, a body, and an optional end date.
2. The announcement goes to the board.
3. The system sends one email to each student in the assigned section courses.
4. A student reads the announcement on the board.
5. The announcement stops showing at the end date or the placement end.
6. The adviser edits or removes the announcement. Each change writes an audit row.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The student email fails | The student misses the email | The board keeps the announcement |
| The announcement has no end date | It stays until the placement end | The rule closes it at the placement end (BR-050) |
| A wrong announcement goes out | Students read a wrong message | The adviser edits or removes it, and the audit row records the change |

## 4. Status sets and transitions

### Weekly report

| State | Meaning | Enter |
| --- | --- | --- |
| submitted | The adviser has the report | The student uploads the report |
| approved | The week is closed | The adviser approves |
| rejected | The student uploads a new revision | The adviser rejects |
| superseded | The old revision stays as history | A new revision replaces it |

The state names stay Draft.

### Evaluation

| State | Meaning | Enter |
| --- | --- | --- |
| draft | The evaluator prepares the scores | The evaluator starts |
| submitted | The evaluation is locked | The evaluator submits |

### Completion

| State | Meaning | Enter |
| --- | --- | --- |
| pending | The employer has not confirmed | Both evaluations exist |
| employer_confirmed | The adviser can confirm | The employer confirms |
| completed | The form exists | The adviser confirms |

### Announcement

| State | Meaning | Enter |
| --- | --- | --- |
| posted | The assigned students see it | The adviser posts |
| removed | The adviser removed it | The adviser removes it |
| expired | The end date or the placement end passed | The system hides it |

## 5. Failure paths per workflow

- ADV-WF-001: see the failure table in section 3.
- ADV-WF-002: see the failure table in section 3.
- ADV-WF-003: see the failure table in section 3.

## 6. Open questions

- ADV-OQ-008: does an adviser rejection need a written reason?
