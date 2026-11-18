# OJT Adviser Screen List and Navigation

Role: OJT Adviser
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- A screen holds one purpose and one main action.
- The adviser reads the placements where the adviser is the adviser of record.
- The adviser does not read company documents.

## 2. Screen list

| ID | Screen | Purpose | Main data | Permission |
| --- | --- | --- | --- | --- |
| ADV-SC-001 | Home | Show the queue and the next decision | Pending reports, oldest week, pending evaluations | weekly_report: read |
| ADV-SC-002 | Placements | List the assigned placements | Student, company, dates, approved minutes | placement: read |
| ADV-SC-003 | Placement detail | Show one placement, the hours, and the reports | Student, company, time entries, reports, evaluation | placement: read, time_entry: read |
| ADV-SC-004 | Weekly report queue | List the reports that wait | Week, student, revision, age | weekly_report: read |
| ADV-SC-005 | Weekly report detail | Read the file and decide | File, revision, employer comment, decision | weekly_report: read, decide |
| ADV-SC-006 | Evaluation form | Submit the five scores | Five scores, comment | evaluation: read, create |
| ADV-SC-007 | Completion confirm | Confirm after the employer | Approved minutes, evaluation summaries, dates | completion: read, confirm |
| ADV-SC-008 | Announcements | List the posted announcements | Title, section course, end date, state | announcement: read |
| ADV-SC-009 | Announcement form | Post or edit an announcement | Title, body, end date | announcement: create, update, delete |
| ADV-SC-010 | Workload report | Read the own queue report | Adviser, section course, students, pending work | report: read, export |

## 3. Navigation map

```mermaid
flowchart TD
  HOME[Home] --> QUEUE[Weekly report queue]
  HOME --> PLACEMENTS[Placements]
  QUEUE --> REPORT[Weekly report detail]
  REPORT --> DECISION[Decision form]
  PLACEMENTS --> DETAIL[Placement detail]
  DETAIL --> EVAL[Evaluation form]
  DETAIL --> COMPLETE[Completion confirm]
  HOME --> ANNOUNCE[Announcements]
  ANNOUNCE --> ANNOUNCEFORM[Announcement form]
  HOME --> WORKLOAD[Workload report]
```

## 4. Entry points and exits

- The home is the entry point after sign-in.
- The queue opens the oldest report first.
- The placement detail opens the evaluation and the completion.
- A decision returns to the queue with the next report.
- The announcement form returns to the list.
- A deep link checks the adviser of record.

## 5. Parked items

- A bulk approve action. Each report takes one decision.
- A message to one student. The announcement reaches the section course.
- A company document view. The adviser holds no access.
