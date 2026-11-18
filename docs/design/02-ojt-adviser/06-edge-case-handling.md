# OJT Adviser Edge Case Handling

Role: OJT Adviser
Last updated: 2026-11-18
Status: Draft

## 1. How to read an edge case

- A case holds a trigger, the effect, the system action, and the recovery.
- The system action is automatic.
- The recovery names the person who acts.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| ADV-EH-001 | The employer stays silent | Covered |
| ADV-EH-002 | The adviser rejects many times | Covered |
| ADV-EH-003 | The adviser changes mid-week | Covered |
| ADV-EH-004 | A late entry lands after approval | Covered |
| ADV-EH-005 | The student uploads the wrong file | Covered |
| ADV-EH-006 | A week has no report | Covered |
| ADV-EH-007 | A score is wrong after both evaluations | Covered |
| ADV-EH-008 | The adviser leaves before the confirmation | Covered |
| ADV-EH-009 | An announcement meets the placement end | Covered |
| ADV-EH-010 | Two advisers decide the same week | Covered |
| ADV-EH-011 | The queue shows a moved placement | Covered |

## 3. Edge case detail

### ADV-EH-001 The employer stays silent

Trigger: The week ends and the employer writes no comment.
Effect: The adviser queue holds a report with no employer input.
System: The report shows "No employer comment."

Recovery: The adviser approves. The report keeps the note.
Traces to: BR-034, ADV-EC-001.

### ADV-EH-002 The adviser rejects many times

Trigger: The student uploads a revision after each rejection.
Effect: The week holds many revisions and the queue repeats.
System: The queue shows the revision count. The week stays in the queue.

Recovery: The adviser decides the current revision.
Traces to: BR-035, BR-038, ADV-EC-002.

### ADV-EH-003 The adviser changes mid-week

Trigger: The admin moves the placement to a new adviser.
Effect: The old adviser loses access to the week.
System: The queue drops the report for the old adviser. The new adviser gets the report.

Recovery: The new adviser of record reads the report and decides.
Traces to: BR-033, ADV-EC-003.

### ADV-EH-004 A late entry lands after approval

Trigger: The student logs an entry for an approved week.
Effect: The approved minutes change after the decision.
System: A new revision opens. The old revision stays as history. The employer comment and the adviser decision repeat.

Recovery: The employer comments again. The adviser approves the new revision.
Traces to: BR-037, ADV-EC-004.

### ADV-EH-005 The student uploads the wrong file

Trigger: The file holds the wrong week or the wrong content.
Effect: The adviser cannot approve the week.
System: The report shows the file name and the week.

Recovery: The adviser rejects with a reason. The student uploads the correct file.
Traces to: BR-035, ADV-EC-005.

### ADV-EH-006 A week has no report

Trigger: The week ends and the student uploads no report.
Effect: The week has no adviser decision and no approved report.
System: The week shows as missing. The hours stay unapproved.

Recovery: The adviser marks the week as missing. The minutes do not count.
Traces to: BR-042, ADV-EC-006.

### ADV-EH-007 A score is wrong after both evaluations

Trigger: The school finds a wrong score after both evaluators submitted.
Effect: The evaluation is locked.
System: The form shows the scores as read-only.

Recovery: The admin reopens the evaluation with a reason. The evaluator submits again.
Traces to: BR-040, ADV-EC-007.

### ADV-EH-008 The adviser leaves before the confirmation

Trigger: The adviser leaves the school before the completion confirmation.
Effect: The placement holds an inactive adviser. The confirmation waits.
System: The completion button shows "The adviser is inactive."

Recovery: The admin moves the placement. The new adviser confirms.
Traces to: BR-033, ADV-EC-008.

### ADV-EH-009 An announcement meets the placement end

Trigger: The adviser posts an announcement near the placement end.
Effect: The placement end hides the announcement.
System: The announcement state becomes expired.

Recovery: The adviser posts for the next placement.
Traces to: BR-050, ADV-EC-009.

### ADV-EH-010 Two advisers decide the same week

Trigger: Two requests decide the same report at the same time.
Effect: One decision can overwrite the other.
System: The report holds a version. The second decision blocks with "The report changed. Reload it."

Recovery: The second adviser reloads. The first decision stays.
Traces to: BR-035.

### ADV-EH-011 The queue shows a moved placement

Trigger: The admin moves a placement while the queue is open.
Effect: The old queue holds a stale row.
System: The queue reloads on the next action. The stale row shows "This placement moved."

Recovery: The new adviser decides. The old adviser returns to the home.
Traces to: BR-033.
