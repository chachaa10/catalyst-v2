# Student Decision Log, Part B

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## Later decisions

### STU-D-009 The time entry fields

ID: STU-D-009

Topic: The time entry fields

Question asked: Which fields does a time entry hold, and which limits apply?

Decision: A time entry holds a date, a start time, an end time, a break, and a task. It overlaps no other entry. It covers at most 16 hours in one day.

Reason: The five fields give the employer enough to approve. Total minutes alone lose the evidence. Start and end alone lose the task record.

Alternatives considered: B, date and total minutes. C, start and end only.

Affects: BR-059, BR-060, STU-WF-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-010 The upload window

ID: STU-D-010

Topic: The upload window

Question asked: When can the student upload the weekly report?

Decision: The upload opens on the Monday after the week and closes on the next Sunday. A late upload still works and shows as late.

Reason: A late report still carries evidence. A hard close rejects a real report. No window hides a delay.

Alternatives considered: B, a hard close. C, no window.

Affects: BR-061, STU-WF-002

Source: none

Date: 2026-11-18

Status: Confirmed

### STU-D-011 The data subject request

ID: STU-D-011

Topic: The data subject request

Question asked: What does a data subject request cover?

Decision: The request covers access and correction, with a decision on deletion. The record set is the student record, the applications, the hours, and the reports.

Reason: It matches the retention rule. Deletion alone ignores a wrong name. Every record of the school reaches other students.

Alternatives considered: B, deletion only. C, every record.

Affects: BR-062, STU-OQ-004

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-012 A program change

ID: STU-D-012

Topic: A program change

Question asked: What happens when a student changes program?

Decision: A program change creates a new enrollment and a new student record. The old record stays as history. A live placement ends first.

Reason: It keeps the history and avoids a placement in the wrong program. An in-place change breaks the section and the placement. A program edit leaves a live placement with the wrong course.

Alternatives considered: B, an in-place change. C, an edit on the record.

Affects: BR-063, STU-OQ-006

Source: none

Date: 2026-11-18

Status: Confirmed

Status: Confirmed

### STU-D-013 The first sign in credential

ID: STU-D-013

Topic: The first sign in credential

Question asked: How does a student sign in the first time?

Decision: The system generates one password for each student. The invitation email carries the link, the student ID, and the generated password. The link opens a first-sign-in page and holds no password. The student signs in and sets a new password.

Reason: A generated password gives the admin a simple hand-off. A password inside the link leaks through chat, mail, and browser history. The first-sign-in change limits the window of the generated password.

Alternatives considered: B, the link holds the password. C, the student sets a password with no generated password.

Affects: STU-D-008, BR-058, BR-065, STU-US-001

Source: none

Date: 2026-11-18

Status: Confirmed

Revises: STU-D-008. That decision uses a link with no generated password.

Accepted risk: the generated password sits in the student mailbox until the first sign-in.

### STU-D-014 The invitation email

ID: STU-D-014

Topic: The invitation email

Question asked: How does the invitation reach the student, and what does the admin see?

Decision: The system sends one email for each selected student with the link, the student ID, and the generated password. The action reports each student as created, mailed, or skipped with a reason. Each creation writes an audit row.

Reason: The email reaches the student without a hand-off. A per-row result shows a partial failure. A total alone hides the failed row.

Alternatives considered: A, the admin copies a list. C, one shared password.

Affects: BR-066, ADM-D-025, ADM-US-027

Source: none

Date: 2026-11-18

Status: Confirmed

### STU-D-015 The report file terms

ID: STU-D-015

Topic: The report file terms

Question asked: Which file types and which size does the weekly report accept?

Decision: The report is one PDF of at most 10 MB. The system scans the file. The week shows the file name and the size.

Reason: It matches the company document rule. A free file type accepts a harmful or huge file. A text box loses the evidence.

Alternatives considered: B, any type up to 25 MB. C, a text box.

Affects: BR-094, STU-OQ-009

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

## 4. Revised and replaced decisions
