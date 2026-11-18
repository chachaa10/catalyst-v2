# OJT Adviser Rules, Permissions, and Notifications

Role: OJT Adviser
Last updated: 2026-11-18
Status: Draft

## 1. Rule enforcement

| Rule | Check | Where | On break |
| --- | --- | --- | --- |
| BR-032 | The adviser owns the weekly decisions | Every report action | The action is hidden |
| BR-033 | Only the current adviser of record acts | Every placement query | The row is absent |
| BR-034 | The employer comment is optional | Report detail | The adviser decides with no comment |
| BR-035 | A rejection creates a revision | Report decision | The old revision stays as history |
| BR-036 | The week runs Monday to Sunday | Report upload and decision | The week label shows the range |
| BR-037 | A late entry recomputes the minutes | Time entry save | A new revision opens |
| BR-038 | No revision limit | Report queue | The week stays in the queue |
| BR-039 | The adviser reads the hours and the reports, not the company documents | Placement query | The document control is absent |
| BR-040 | Five criteria on a 1 to 5 scale | Evaluation form | "Enter a score for each criterion." |
| BR-041 | The employer confirms first | Completion confirm | "The employer has not confirmed." |
| BR-042 | No report, no count | Progress and completion | The week minutes stay unapproved |
| BR-043 | The adviser clock uses the school-day calendar | Queue age | A holiday is skipped |
| BR-044 | Three adviser notices | Notice design | The notice is missing |
| BR-045 | The workload report columns | Report detail | The column is missing |
| BR-046 | The employer scores stay hidden until the adviser submits | Evaluation form | The scores are hidden |
| BR-047 | The announcement audience is the assigned section courses | Announcement form | The audience is empty |
| BR-048 | One email for each student | Announcement post | The board still shows it |
| BR-049 | Each announcement change writes an audit row | Announcement save | The save rolls back |
| BR-050 | The announcement stops at the end date or the placement end | Board query | The announcement is hidden |
| BR-095 | A rejection needs a written reason | Report decision | "The reason is needed." |

## 2. Permissions applied

| Screen | View | Create | Edit | Approve | Hidden or disabled |
| --- | --- | --- | --- | --- | --- |
| Home | Own queue | - | - | - | - |
| Placements | Own placements | - | - | - | A non-assigned placement is absent |
| Placement detail | Own placement | - | - | - | The company document tab is absent |
| Weekly report queue | Own queue | - | - | - | A non-assigned report is absent |
| Weekly report detail | Own report | - | Decision | Approve, reject | The employer comment is read-only |
| Evaluation form | Own evaluation | Evaluation | Draft | - | The form locks after submit |
| Completion confirm | Own completion | - | - | Confirm | The button is disabled before the employer |
| Announcements | Own section courses | Announcement | Announcement | - | A non-assigned section is absent |
| Workload report | Own rows | - | - | - | The export needs `report: export` |

The adviser never edits a time entry, an employer comment, or a student record.

## 3. Notifications received

| Event | When | Template |
| --- | --- | --- |
| New weekly report | The student uploads | N-ADV-01 |
| New revision | The student uploads a revision | N-ADV-02 |
| Placement change | The admin moves or adds a placement | N-ADV-03 |

## 4. Reports and exports

| Report | Filters | Export |
| --- | --- | --- |
| Adviser workload | Term, adviser, section course | CSV |

The adviser sees the own rows only.

## 5. Audit entries

| Action | Row |
| --- | --- |
| Report approve or reject | Actor, role, action, target, week, revision, reason, time, outcome |
| Evaluation submit | Actor, role, action, target, score count, time, outcome |
| Completion confirm | Actor, role, action, target, time, outcome |
| Announcement create, edit, or remove | Actor, role, action, target, audience, reason, time, outcome |
| Sensitive read | Actor, role, action, target, time, outcome |
| Denied action | Actor, role, action, target, reason, outcome |

## 6. Data touched

| Data item | Read | Write |
| --- | --- | --- |
| Placement | Own | No |
| Time entry | Own placements | No |
| Weekly report | Own placements | Decision only |
| Evaluation | Own placements | Create and submit |
| Completion | Own placements | Confirm |
| Announcement | Own section courses | Create, edit, remove |
| Student | Name, program, year level, section course | No |
| Company | Name only | No |
| Company document, MOA | No | No |
| Report | Own rows | No |
