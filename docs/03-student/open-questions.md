# Student Open Questions

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a question

- Each question holds the topic, the detail, the owner, and the effect of a late answer.
- A question moves to section 4 when the school answers it.
- A risk in section 5 names the chance and the effect.

## 2. Question index

| ID | Topic | Status |
| --- | --- | --- |
| [STU-OQ-001](#stu-oq-001-the-open-application-cap) | The open application cap | Answered |
| [STU-OQ-002](#stu-oq-002-the-posting-fields) | The posting fields | Answered |
| [STU-OQ-003](#stu-oq-003-a-second-application) | A second application | Answered |
| [STU-OQ-004](#stu-oq-004-the-data-subject-request) | The data subject request | Answered |
| [STU-OQ-005](#stu-oq-005-the-student-initial-password) | The student initial password | Answered |
| [STU-OQ-006](#stu-oq-006-a-program-change) | A program change | Answered |
| [STU-OQ-007](#stu-oq-007-the-time-entry-and-report-fields) | The time entry and report fields | Answered |
| [STU-OQ-008](#stu-oq-008-the-student-invitation-details) | The student invitation details | Answered |
| [STU-OQ-009](#stu-oq-009-the-report-file-terms) | The report file terms | Answered |

## 3. Open questions

None.

## 4. Answered questions

### STU-OQ-009 The report file terms

Answer: The report is one PDF of at most 10 MB. The system scans the file. The week shows the file name and the size.

Decision: [STU-D-015](./decision-log-b-hours-and-records.md#stu-d-015-the-report-file-terms)

Date: 2026-11-18

### STU-OQ-001 The open application cap

Answer: No cap. Acceptance of one offer withdraws every other open application.

Decision: [STU-D-005](./decision-log-a-account-and-apply.md#stu-d-005-the-application-cap)

Date: 2026-11-18

### STU-OQ-002 The posting fields

Answer: The title, the description, the company, the location, the work mode, the dates, the slots, and the application deadline.

Decision: [STU-D-006](./decision-log-a-account-and-apply.md#stu-d-006-the-posting-fields)

Date: 2026-11-18

### STU-OQ-003 A second application

Answer: The student can apply again to the same posting once. A second withdrawal blocks a third try.

Decision: [STU-D-007](./decision-log-a-account-and-apply.md#stu-d-007-a-second-application)

Date: 2026-11-18

### STU-OQ-005 The student initial password

Answer: The student account starts from one email invitation link. The student sets the first password.

Decision: [STU-D-008](./decision-log-a-account-and-apply.md#stu-d-008-the-student-first-password)

Date: 2026-11-18

### STU-OQ-004 The data subject request

Answer: The request covers access and correction, with a decision on deletion, for the student record, the applications, the hours, and the reports.

Decision: [STU-D-011](./decision-log-b-hours-and-records.md#stu-d-011-the-data-subject-request)

Date: 2026-11-18

### STU-OQ-006 A program change

Answer: A program change creates a new enrollment and a new student record. The old record stays as history. A live placement ends first.

Decision: [STU-D-012](./decision-log-b-hours-and-records.md#stu-d-012-a-program-change)

Date: 2026-11-18

### STU-OQ-007 The time entry and report fields

Answer: There is no separate time-entry workflow. Use the [WAR design](../uiux/shared/war-workflow.md) for daily draft fields and the signed weekly file.

Decision: [LCC OJT baseline](../design/shared/design-decisions.md#sys-dd-025-lcc-ojt-baseline)

Date: 2026-11-18

### STU-OQ-008 The student invitation details

Answer: The system generates one password for each student. The invitation email holds the link, the student ID, and the password. The link holds no password. The student sets a new password at first sign-in.

Decision: [STU-D-013](./decision-log-b-hours-and-records.md#stu-d-013-the-first-sign-in-credential)

Date: 2026-11-18

## 5. Risks for this role

Risk: The student holds several open applications. Acceptance closes the rest.

Risk: A student without an email cannot receive a notice.

Risk: A program change can leave a placement in the wrong program.
