# OJT Adviser Screen Details

Role: OJT Adviser
Last updated: 2026-11-18
Status: Draft

## 1. How to read a screen

- Each row holds the information, the actions, and the four states.
- The adviser reads the placements where the adviser is the adviser of record.
- The employer comment is visible. The employer scores stay hidden until the adviser submits.

## 2. Screens

| ID | Information | Actions | Empty | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| ADV-SC-001 Home | Pending reports, oldest week, pending evaluations, placement count | Open the queue, open a placement | "No report waits." | Card skeleton | "The queue did not load." Retry | The queue shows |
| ADV-SC-002 Placements | Student, company, dates, approved minutes, state | Filter, open | "No placement yet." | Table skeleton | "The placements did not load." Retry | The rows show |
| ADV-SC-003 Placement detail | Student, company, dates, minutes, time entries, reports, evaluation | Open a report, open the evaluation, open the completion | "The placement is not found." | Panel skeleton | "The placement did not load." Retry | The record shows. The tabs work |
| ADV-SC-004 Weekly report queue | Week, student, revision, age | Sort, open | "No report waits." | Table skeleton | "The queue did not load." Retry | The oldest report is first |
| ADV-SC-005 Weekly report detail | File name, size, week, revision, employer comment, history | Approve, reject, download | "The report is not found." | Panel skeleton | "The report did not load." Retry | The decision shows. The next report opens |
| ADV-SC-006 Evaluation form | Five scores, comment, placement | Save draft, submit | Blank form | Form skeleton | Field errors stay | The evaluation locks. The employer scores show |
| ADV-SC-007 Completion confirm | Approved minutes, course minutes, evaluation summaries, dates | Confirm | "The employer has not confirmed." | Panel skeleton | "The completion did not load." Retry | The form exists. The student gets the notice |
| ADV-SC-008 Announcements | Title, section course, end date, state | Create, edit, remove | "No announcement yet. Post one." | Table skeleton | "The announcements did not load." Retry | The announcement shows on the board |
| ADV-SC-009 Announcement form | Title, body, end date | Save, remove | Blank form | Form skeleton | Field errors stay | The board updates. The emails queue |
| ADV-SC-010 Workload report | Adviser, section course, students, pending reports, oldest report, pending evaluations, completed placements | Filter, export | "No row for this filter." | Table skeleton | "The report did not load." Retry | The rows show. The export starts |

The report detail shows the employer comment. It shows no employer score.
The evaluation form shows the employer scores only after the adviser submits (BR-046).
The completion confirm is disabled until the employer confirms (BR-041).
