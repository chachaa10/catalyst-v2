# OJT Adviser Data, Notifications, and Reports

Role: OJT Adviser
Last updated: 2026-11-18
Status: Earlier design for reference

The fields and notice list below describe the earlier review process. Use the [current adviser workflows](03-workflows-and-status-flows.md) for initial folders, signed WARs, and Narrative Reports.

## 1. Data this role enters

| Field | Record | Note |
| --- | --- | --- |
| Decision | Weekly report | Approve or reject |
| Reason | Weekly report | A rejection needs a reason (BR-095) |
| Score | Evaluation | One score for each of the five criteria |
| Comment | Evaluation | Free text |
| Confirmation | Completion | The adviser confirms after the employer |

### Announcement

| Field | Needed | Note |
| --- | --- | --- |
| Title | Yes | - |
| Body | Yes | - |
| End date | No | The placement end closes the notice (BR-050) |
| Poster | Yes | The adviser (ADV-D-018) |

Open: the evaluation fields (ADV-OQ-005).

## 2. Data this role views

| Record | Content |
| --- | --- |
| Placement | The student, the company, the dates, the approved hours |
| Time entry | The date, the minutes, and the employer decision |
| Weekly report | The file, the revision, the week, and the employer comment |
| Evaluation | The five scores and the comments (ADV-D-008) |
| Completion | The two confirmation dates and the form |

The adviser sees only the placements where the adviser is the adviser of record (ADV-D-002).

The adviser sees the employer scores only after the adviser submits (BR-046).

## 3. Field rules

- One weekly report for each week, with one or more revisions (BR-035).
- The employer comment can stay empty (BR-034).
- A week runs from Monday to Sunday (BR-036).
- A week has no revision limit (BR-038).

## 4. Notifications

The adviser receives three notices by email (BR-044).

| Notice | When |
| --- | --- |
| New weekly report | The student uploads a report |
| New revision | The student uploads a revision |
| Placement change | The admin adds or moves a placement |

## 5. Reports and records

The adviser workload report is one of the five reports (BR-005).

The report shows the adviser, the section course, and the students. It shows the pending reports, the oldest pending report, the pending evaluations, and the completed placements (BR-045).

The evaluation holds five criteria on a 1 to 5 scale (BR-040).

The completion form exists after the adviser confirmation (BR-041).

Open: the filters.

## 6. Export and print

Open: whether the adviser exports the queue or one report.

## 7. Audit trail

Each weekly report decision writes one audit row (BR-029).

The row holds the actor, the role, the action, the target, the reason, the time, and the outcome.

## 8. Open questions

None.
