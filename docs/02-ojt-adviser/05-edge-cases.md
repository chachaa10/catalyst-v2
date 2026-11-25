# OJT Adviser Edge Cases

Role: OJT Adviser
Last updated: 2026-11-18
Status: Earlier design for reference

These cases document the earlier design. Use the [LCC coverage check](../shared/lcc-ojt-coverage.md) and [WAR design](../uiux/shared/war-workflow.md) for current correction and recovery cases.

## 1. How to read an edge case

- Each case holds a trigger, an effect, a rule, a recovery, and a status.
- The status is Covered, Proposed, or Open.
- A Covered case follows a confirmed decision.
- An Open case needs a decision.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| [ADV-EC-001](#adv-ec-001-the-employer-stays-silent) | The employer stays silent | Covered |
| [ADV-EC-002](#adv-ec-002-the-adviser-rejects-many-times) | The adviser rejects many times | Covered |
| [ADV-EC-003](#adv-ec-003-the-adviser-changes-mid-week) | The adviser changes mid-week | Covered |
| [ADV-EC-004](#adv-ec-004-a-late-entry-lands-after-approval) | A late entry lands after approval | Covered |
| [ADV-EC-005](#adv-ec-005-the-student-uploads-the-wrong-file) | The student uploads the wrong file | Covered |
| [ADV-EC-006](#adv-ec-006-a-week-has-no-report) | A week has no report | Covered |
| [ADV-EC-007](#adv-ec-007-a-score-is-wrong-after-both-evaluations) | A score is wrong after both evaluations | Covered |
| [ADV-EC-008](#adv-ec-008-the-adviser-leaves-before-the-confirmation) | The adviser leaves before the confirmation | Covered |
| [ADV-EC-009](#adv-ec-009-an-announcement-meets-the-placement-end) | An announcement meets the placement end | Covered |

## 3. Edge cases

### ADV-EC-001 The employer stays silent

Trigger: The week ends and the employer writes no comment.

Effect: The adviser queue holds a report with no employer input.

Rule: ADV-D-003 makes the comment optional.

Recovery: The adviser approves and the report shows a note.

Status: Covered.

Affects: ADV-D-003, BR-034.

### ADV-EC-002 The adviser rejects many times

Trigger: The student uploads a new revision after each rejection.

Effect: The week holds many revisions and the queue repeats.

Rule: ADV-D-007 sets no revision limit and keeps the week in the queue.

Recovery: The week stays in the queue and shows its revision count.

Status: Covered.

Affects: ADV-D-004, BR-035.

### ADV-EC-003 The adviser changes mid-week

Trigger: The admin moves the placement to a new adviser.

Effect: The old adviser loses access to the week.

Rule: ADV-D-002 gives the read and approve right to the current adviser of record.

Recovery: The new adviser of record reads the report and decides.

Status: Covered.

Affects: ADV-D-002, BR-033.

### ADV-EC-004 A late entry lands after approval

Trigger: The student logs a time entry for a week that the adviser approved.

Effect: The approved hours change after the decision.

Rule: ADV-D-006 creates a new revision and recomputes the hours.

Recovery: The employer comments again and the adviser approves the new revision.

Status: Covered.

Affects: ADV-WF-001.

### ADV-EC-005 The student uploads the wrong file

Trigger: The uploaded report holds the wrong week or the wrong content.

Effect: The adviser cannot approve the week.

Rule: ADV-D-004 sends the week back for a new revision.

Recovery: The student uploads the correct file as a new revision.

Status: Covered.

Affects: ADV-D-004, BR-035.

### ADV-EC-006 A week has no report

Trigger: The week ends and the student uploads no report.

Effect: The week has no adviser decision and no approved report.

Rule: ADV-D-012 keeps the hours of that week unapproved.

Recovery: The adviser marks the week as missing. The hours do not count.

Status: Covered.

Affects: ADV-WF-001.

### ADV-EC-007 A score is wrong after both evaluations

Trigger: The school finds a wrong score after both evaluators submitted.

Effect: The evaluation is locked.

Rule: ADM-D-019 gives the admin an evaluation reopen with a reason.

Recovery: The admin reopens the evaluation, and the evaluator submits again.

Status: Covered.

Affects: ADM-D-019, BR-040.

### ADV-EC-008 The adviser leaves before the confirmation

Trigger: The adviser leaves the school before the completion confirmation.

Effect: The placement holds an inactive adviser, and the confirmation waits.

Rule: ADV-D-002 gives the right to the current adviser of record. ADM-D-010 lets the admin move the placement.

Recovery: The admin moves the placement, and the new adviser confirms.

Status: Covered.

Affects: ADV-D-002, ADM-D-010.

### ADV-EC-009 An announcement meets the placement end

Trigger: The adviser posts an announcement near the placement end.

Effect: The placement end hides the announcement.

Rule: BR-050 stops the announcement at the placement end.

Recovery: The adviser posts for the next placement.

Status: Covered.

Affects: ADV-D-019, BR-050.

## 4. Coverage check against the workflows

- ADV-WF-001 covers the silent employer, the repeated rejection, the adviser change, the late entry, the wrong file, and the missing week.
- ADV-WF-002 covers the missing evaluation, the early adviser confirmation, the wrong score, and the adviser exit.
- ADV-WF-003 covers the failed email, the missing end date, and the wrong message.
- ADV-WF-001 does not cover a failed file scan or a lost approval record.

## 5. Open questions

None.
