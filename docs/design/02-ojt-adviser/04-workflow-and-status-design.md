# OJT Adviser Workflow and Status Design

Role: OJT Adviser
Last updated: 2026-11-18
Status: Earlier design for reference

Use the [current adviser workflows](../../02-ojt-adviser/03-workflows-and-status-flows.md). Do not implement the older steps for separate time approval, evaluation, or completion.

## 1. How to read a workflow

- A workflow holds a trigger, the steps, the status changes, and the failure paths.
- Each step names the actor and the system action.
- The "Others told" column names the notice that leaves the system.

## 2. Workflow list

| ID | Workflow | Trigger | Status |
| --- | --- | --- | --- |
| ADV-WD-001 | Weekly report review | The student uploads a report | Draft |
| ADV-WD-002 | Evaluation and completion | The placement reaches the end or the minutes | Draft |
| ADV-WD-003 | Announcement | The adviser posts a message | Draft |

## 3. Workflow detail

### 3.1 ADV-WD-001 Weekly report review

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | The student uploads the report | Sets submitted. Queues the employer and adviser notices | The employer gets N-EMP-04. The adviser gets N-ADV-01 |
| 2 | The employer comments or skips | Keeps the comment empty or stores it | None |
| 3 | The adviser opens the report | Shows the file, the week, the revision, and the comment | None |
| 4 | The adviser approves | Sets approved. The week closes. The hours count | The student gets N-STU-05 |
| 5 | The adviser rejects with a reason | Sets rejected. The week returns to the student | The student gets N-STU-05 |
| 6 | The student uploads a revision | Sets the old report superseded. The new report submitted | The employer and adviser get the notices again |

A late time entry after approval creates a new revision (BR-037).

### 3.2 ADV-WD-002 Evaluation and completion

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | The employer submits the evaluation | Locks the employer scores | None |
| 2 | The adviser submits the evaluation | Locks the adviser scores. Shows the employer scores | None |
| 3 | The employer confirms | Sets employer_confirmed | The adviser gets a task |
| 4 | The adviser confirms | Sets completed. Creates the completion form | The student gets N-STU-06. The employer gets N-EMP-05 |

The adviser confirm is disabled until the employer confirms (BR-041).

### 3.3 ADV-WD-003 Announcement

| Step | User does | System does | Others told |
| --- | --- | --- | --- |
| 1 | The adviser writes the title, the body, and the end date | Checks the audience and the date | None |
| 2 | The adviser posts | Sets posted. Shows it on the board. Queues one email for each student | Each student gets N-ANN-01 |
| 3 | The adviser edits | Writes the audit row. Updates the board | None |
| 4 | The adviser removes | Sets removed. Hides it from the board | None |
| 5 | The end date or the placement end passes | Sets expired. Hides it from the board | None |

The audience is the students in the section courses assigned to the adviser at the post time (ADV-DD-001).

## 4. Status sets and transitions

### Weekly report

| State | Enter | Leave |
| --- | --- | --- |
| submitted | The student uploads | The adviser approves or rejects |
| approved | The adviser approves | A late entry creates a revision |
| rejected | The adviser rejects with a reason | The student uploads a revision |
| superseded | A new revision replaces the old | No path |

### Evaluation

| State | Enter | Leave |
| --- | --- | --- |
| draft | The evaluator starts | The evaluator submits |
| submitted | The evaluator submits | The admin reopens with a reason |

### Completion

| State | Enter | Leave |
| --- | --- | --- |
| pending | Both evaluations exist | The employer confirms |
| employer_confirmed | The employer confirms | The adviser confirms |
| completed | The adviser confirms | No path |

### Announcement

| State | Enter | Leave |
| --- | --- | --- |
| posted | The adviser posts | The adviser removes, or the end date passes |
| removed | The adviser removes | No path |
| expired | The end date or the placement end passes | No path |

## 5. Failure paths

| Failure | Effect | Recovery |
| --- | --- | --- |
| The employer stays silent | The adviser decides with no comment | The adviser approves. The report shows a note |
| The adviser rejects many times | The week stays in the queue | The student uploads a revision. The revision count shows |
| The adviser changes mid-week | The old adviser loses access | The new adviser of record decides |
| A late entry lands after approval | The hours change | A new revision repeats the employer comment and the adviser decision |
| The student uploads a wrong file | The adviser cannot approve | The adviser rejects. The student uploads the correct file |
| A week has no report | The hours stay unapproved | The adviser marks the week as missing. The hours do not count |
| A score is wrong after both evaluations | The evaluation is locked | The admin reopens with a reason |
| The adviser leaves before the confirmation | The placement holds an inactive adviser | The admin moves the placement |
| An announcement meets the placement end | The announcement hides | The adviser posts for the next placement |
