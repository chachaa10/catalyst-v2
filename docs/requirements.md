# Requirements

Status: Draft for review. Last updated: 2026-11-11.

This document states the functional and non-functional requirements for the La Concepcion College OJT portal. Read [Planning](planning.md) for the problem, goals, scope, and risks. Read [Architecture](architecture.md) for the system shape. Read [Role matrix](role-matrix.md) for the access table.

## 1. Product summary

The portal gives five roles one place to complete the OJT lifecycle.

- The student finds a posting, applies, logs hours, and completes the placement.
- The employer posts openings, reviews applicants, approves hours, and evaluates the student.
- The adviser monitors many sections, approves weekly reports, and confirms completion.
- The auditor verifies a company and its MOA for a program and a term.
- The admin manages student, auditor, and adviser accounts, terms, sections, permissions, overrides, reports, and the audit trail.

The system serves one institution. The system keeps the official record in the school system. The portal is the working record.

## 2. Roles and access

### 2.1 Role summary

| Role | Scope | Main work |
| --- | --- | --- |
| Student | Own records | Apply, log hours, read evaluations |
| Employer | Active company membership | Post, review, approve hours, evaluate |
| Auditor | Assigned cases | Verify a company and a MOA |
| Adviser | Assigned sections | Approve reports, evaluate, confirm completion |
| Admin | All records | Manage accounts, sections, policy, overrides, reports |

### 2.2 Access rules

- A user holds one role. A second role needs a second account.
- The system checks the role in the session, in the use case, and in the query.
- The system denies access by default.
- The system writes an audit row for each denied action.
- The UI hides a control when the role lacks the permission. The UI is not a security boundary.
- The admin edits the permission matrix per role, resource, and action.
- The system records each permission change in the audit log.
- The admin and the auditor use MFA at each session.
- A session ends after 30 minutes of inactivity.
- The admin deactivates an account. Deactivation blocks new access. It withdraws open applications. It stops an active placement with a reason. It keeps the records.
- The admin records a reason for each override.

### 2.3 Permission matrix

The permission matrix lives in [Role matrix](role-matrix.md). The first release holds the five fixed roles. The admin can edit the permissions for each role. The admin cannot create a new role.

## 3. Requirement priorities

- **Must**: The first release cannot ship without the requirement.
- **Should**: The first release includes the requirement when the schedule allows.
- **Could**: A later release includes the requirement.

The first release covers all Must requirements. A Should requirement moves to a later release only with an admin decision.

## 4. Functional requirements

### 4.1 Identity and access

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-001 | The admin manages student, adviser, and auditor accounts. | Must | The admin sees a separate list, detail page, create form, edit form, and deactivate action for each role. The system keeps the record after deactivation. The audit log records each change. |
| FR-002 | The employer self-registers. | Must | The employer sees a registration form. The employer creates a company or joins one. The admin approves the account. |
| FR-003 | The student logs in with the student ID. | Must | The login form accepts a student ID. Email is optional at account creation. |
| FR-004 | The system sets the initial student password to `<studentid>lcc`. | Must | The first login uses the initial password. The system shows a warning. The system does not force a change. |
| FR-005 | The student changes the password. | Must | The new password needs 8 letters, one number, and one symbol. The admin can reset the password. |
| FR-006 | The system gives each account one role. | Must | A second role needs a second account. The UI shows no role switcher. |
| FR-007 | The admin edits the permission matrix. | Must | The admin selects a role, a resource, and an action. The system saves the change. The audit log records the change. |
| FR-008 | The admin and the auditor use MFA. | Must | The system asks for a second factor at each session. The system blocks access without the factor. |
| FR-009 | The system ends an idle session. | Must | The session ends after 30 minutes of inactivity. The user sees a sign-in page. |
| FR-010 | The admin deactivates an account. | Must | The system blocks new access. Open applications move to withdrawn. An active placement ends with a reason. The records stay readable. |
| FR-011 | The system audits a role change. | Must | The audit row holds the actor, target, old role, new role, reason, and time. |

### 4.2 Academics and student import

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-012 | The code holds the program list. | Must | The list holds the 14 program codes and names. The admin cannot edit the list in the first release. |
| FR-013 | The code holds the practicum course list. | Must | The list holds `OJT1` and `OJT2` for each program. Each course holds a program code and a default minute value. |
| FR-014 | The admin creates a term. | Must | The term holds a code, a name, a start date, an end date, and a state. The state is planned, active, or closed. |
| FR-015 | The admin creates a section and assigns one adviser. | Must | The section holds one program, one practicum course, one term, one adviser, and many enrolled students. One adviser can hold many sections. The admin can reassign a section. |
| FR-016 | The admin imports students by XLSX or CSV. | Must | The file holds student ID, first name, middle name, surname, extension name, year level, program code, practicum course code, term code, section code, and optional email. |
| FR-017 | The import validates each row. | Must | A missing program, course, term, or section fails the row. The system shows a row-level error report. |
| FR-018 | The system checks student eligibility. | Must | The student holds an active term enrollment, the correct year level, one section, and no active placement. |
| FR-019 | The student profile shows the school data. | Must | The profile shows the name fields, student ID, program, year level, section, and email. The profile does not show sex or birthday. |

The program list is:

| Code    | Program                            |
| ------- | ---------------------------------- |
| bsa     | BS Accountancy                     |
| bsais   | BS Accounting Information System   |
| bsat    | BS Accounting Technology           |
| bsba    | BS Business Administration         |
| bsce    | BS Civil Engineering               |
| bscrim  | BS Criminology                     |
| bael    | BA English Language                |
| bshrm   | BS Hotel and Restaurant Management |
| bshm    | BS Hospitality Management          |
| bsis    | BS Information Systems             |
| bspsych | BS Psychology                      |
| beed    | Bachelor of Elementary Education   |
| bsed    | BS Education                       |
| bped    | BS Physical Education              |

### 4.3 Companies and MOA

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-020 | The employer creates a company. | Must | The form holds the company name, address, contact, industry, website, and description. |
| FR-021 | The employer uploads the company documents. | Must | The set holds a business license, a DTI or SEC registration, and a signed MOA. |
| FR-022 | The admin approves the company account. | Must | The admin approves or rejects with a reason. The audit log records the decision. |
| FR-023 | The employer joins an existing company. | Must | The employer searches the company list. The employer sends a join request. |
| FR-024 | The admin approves a join request. | Must | The admin approves or rejects with a reason. The audit log records the decision. |
| FR-025 | The employer uploads the signed MOA before the first posting. | Must | The system blocks the first posting without a valid MOA. |
| FR-026 | The MOA lasts one academic year. | Must | The MOA holds a start date and an end date. The system sends a warning 30 days before the end date. |
| FR-027 | The company profile shows the public data. | Must | The profile shows the name, address, industry, website, and description. |
| FR-028 | The system checks each company file. | Must | The file is a PDF, JPG, or PNG. The file is at most 10 MB. The system scans the file. The system serves the file through a signed URL. |

### 4.4 Accreditation

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-029 | The employer opens an accreditation case. | Must | The case holds one company, one program, and one term. |
| FR-030 | The case holds the evidence. | Must | The case holds the company documents, the MOA, and the program details. |
| FR-031 | The auditor decides the case. | Must | The auditor approves or rejects with a reason. The audit log records the decision. |
| FR-032 | The accreditation lasts one academic term. | Must | The accreditation holds a start date and an end date. The end date is the term end date. |
| FR-033 | The admin reopens a rejected case. | Must | The admin gives a reason. The case returns to the submitted state. The audit log records the reason. |
| FR-034 | The posting needs a valid accreditation and MOA. | Must | The system blocks publication without both records. The system shows the missing record. |
| FR-035 | The auditor sees only assigned cases. | Must | The case list filters by the auditor ID. The auditor cannot read student grades. |

### 4.5 Postings

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-036 | The employer creates a posting. | Must | The posting holds a title, a description, slots, conditions, a location, a work mode, a start date, an end date, and an application deadline. |
| FR-037 | The employer edits a posting before the first application. | Must | The system allows the edit. The audit log records the change. |
| FR-038 | The employer closes a posting after the first application. | Must | The system blocks new applications. The employer gives a reason. The audit log records the reason. |
| FR-039 | The employer reopens a posting before the deadline. | Must | The system allows the reopen. The audit log records the change. |
| FR-040 | The employer publishes a posting. | Must | The system checks the accreditation and the MOA. The system records the publisher and the time. |
| FR-041 | The student sees the postings for the own program and term. | Must | The list holds only published postings. The list filters by program and term. |

### 4.6 Applications and offers

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-042 | The student applies to a posting. | Must | The form holds a resume and a cover letter. The student needs an email before the apply action. |
| FR-043 | The system allows one active application per posting and student. | Must | A second application returns an error. The system shows the existing application. |
| FR-044 | The application uses a fixed state set. | Must | The states are submitted, under review, shortlisted, interview, offered, accepted, rejected, and withdrawn. |
| FR-045 | The employer reviews an application. | Must | The employer moves the application through the states. The audit log records each change. |
| FR-046 | The employer records an interview. | Must | The record holds a date, a time, a mode, a location, and notes. |
| FR-047 | The employer sends an offer. | Must | The offer holds a response deadline. The default is 5 working days. |
| FR-048 | The employer extends an offer deadline. | Must | The employer extends once. The system sends a reminder before the deadline. |
| FR-049 | The student answers an offer. | Must | The student accepts or declines. The system records the answer and the time. |
| FR-050 | The system creates a placement on acceptance. | Must | The placement is created in the same transaction. The other open applications move to withdrawn. The filled slot count increases. |
| FR-051 | The employer withdraws an offer. | Must | The employer gives a reason before the student accepts. The application returns to the shortlist. The student sees the reason. |
| FR-052 | The system expires an offer. | Must | An expired offer returns the application to the shortlist. A late accept needs an employer reopen. |
| FR-053 | The student withdraws an application. | Must | The student can withdraw before acceptance. The audit log records the withdrawal. |

### 4.7 Placements

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-054 | The system creates a placement from an accepted offer. | Must | The placement links the application, student, company, program, course, term, and section. |
| FR-055 | The placement holds the working data. | Must | The placement holds the section, the adviser, the supervisor name, the start date, the end date, the course hours, and the status. The adviser comes from the section. |
| FR-056 | The placement uses a fixed state set. | Must | The states are active, completed, and ended. |
| FR-057 | The system allows one active placement per student. | Must | A second active placement returns an error. |
| FR-058 | The adviser or the admin ends a placement. | Must | The actor gives a reason. The system records the reason and the time. |
| FR-059 | The student starts a new placement in the same term. | Must | The new placement needs a new application and offer. The system allows the new record. |
| FR-060 | Approved hours stay with the old placement. | Must | The system does not move minutes to the new placement. |
| FR-061 | The student changes company. | Must | The student needs a new application and offer. The system does not edit the old placement. |

### 4.8 Time entries and weekly reports

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-062 | The student logs a time entry. | Must | The entry holds a date, a start time, an end time, a break, and a task. |
| FR-063 | The system limits a time entry. | Must | The entry is at most 16 hours per day. The system sets no weekly cap. |
| FR-064 | The system rejects an overlap. | Must | The system compares the new entry with the existing entries. An overlap returns an error. |
| FR-065 | The employer approves a time entry. | Must | The employer approves or rejects with a reason. The audit log records the decision. |
| FR-066 | The student edits or deletes an entry before approval. | Must | The system allows the edit or delete. The audit log records the change. |
| FR-067 | A rejected entry returns to the student. | Must | The student sees the reason. The student edits and resubmits. |
| FR-068 | The student uploads a weekly report. | Must | The report is one PDF. The file is at most 10 MB. The student uploads it at the end of the week. |
| FR-069 | The system computes the weekly total. | Must | The total sums the approved minutes for the week. The system shows the total to the student and the adviser. |
| FR-070 | The adviser approves the weekly report. | Must | The adviser approves or rejects with a reason. The audit log records the decision. |
| FR-071 | The system handles a late entry. | Must | An entry after weekly approval needs a new employer approval and a new adviser approval. |
| FR-072 | The employer reads and comments on the weekly report. | Must | The employer sees the report for the placement. The employer comments. The adviser keeps the approval. |
| FR-073 | The system counts approved minutes. | Must | Only approved entries count toward completion. The system stores minutes as integers. |

### 4.9 Evaluations

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-074 | The employer and the adviser each submit one evaluation. | Must | The system blocks completion until both evaluations exist. |
| FR-075 | The evaluation uses five criteria. | Must | The criteria are punctuality, quality of work, communication, teamwork, and professionalism. |
| FR-076 | The evaluation uses a 1 to 5 scale. | Must | Each criterion holds one score. Each criterion has equal weight. |
| FR-077 | The system computes the summary score. | Must | The summary is the average of the two evaluation averages. |
| FR-078 | The evaluation locks after submission. | Must | The evaluator cannot edit a submitted evaluation. |
| FR-079 | The admin reopens an evaluation. | Must | The admin gives a reason. The evaluator can edit and resubmit. The audit log records the reason. |
| FR-080 | The student sees the scores after both submit. | Must | The student sees the scores and the comments. The student sees no partial result. |

### 4.10 Completion

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-081 | The employer confirms completion first. | Must | The system records the employer confirmation and the time. |
| FR-082 | The adviser confirms completion second. | Must | The system records the adviser confirmation and the time. |
| FR-083 | Completion needs the approved minutes and both evaluations. | Must | The system checks the minutes and the evaluations. A missing item blocks completion. |
| FR-084 | The system creates the completion form. | Must | The form shows the student, company, course, approved hours, evaluation scores, and the two confirmation dates. |
| FR-085 | The employer and the adviser sign the form. | Must | Each actor signs electronically. The system records the signer and the time. |
| FR-086 | The admin downloads the form. | Must | The admin sees a PDF download. The system records the download. |
| FR-087 | The school keeps the official grade. | Must | The portal does not compute the official grade. The portal shows the summary score only. |

### 4.11 Documents

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-088 | The system accepts PDF, JPG, and PNG files. | Must | The system rejects another type. The system shows the allowed types. |
| FR-089 | The system limits a file to 10 MB. | Must | The system rejects a larger file. The system shows the limit. |
| FR-090 | The system scopes document access. | Must | The owner and the scoped roles read the file. The admin reads all files. |
| FR-091 | The system scans each upload. | Must | The system blocks download until the scan is clean. |
| FR-092 | The system serves a signed URL. | Must | The URL expires after a short time. The system records the download. |
| FR-093 | The system keeps the records for one academic year after completion. | Must | The system moves the records to a read-only archive after the period. |
| FR-094 | The admin reads the archive. | Must | The admin sees the archived records. The other roles see no archive record. |

### 4.12 Reports

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-095 | The system gives five reports. | Must | The reports are student progress, company engagement, adviser workload, accreditation and compliance, and admin global. |
| FR-096 | The system exports CSV and XLSX. | Must | Each report offers both formats. The export uses the current filter. |
| FR-097 | The system scopes report rows. | Must | The student sees own rows. The employer sees company rows. The adviser sees section rows. The auditor sees assigned case rows. The admin sees all rows. |
| FR-098 | The system shows the report filters. | Must | The filters cover term, program, company, section, and placement status. |

The five reports are:

1. **Student progress**: student, program, company, placement dates, approved hours, remaining hours, evaluation summary, and completion status.
2. **Company engagement**: company, accreditation status, active postings, applications, offers, placements, and completed students.
3. **Adviser workload**: adviser, section, students, pending weekly reports, pending evaluations, and completions.
4. **Accreditation and compliance**: company, program, term, case status, MOA expiry, accreditation expiry, and posting count.
5. **Admin global**: counts by program, term, company, placement status, completion rate, and audit exceptions.

### 4.13 Audit

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-099 | The audit log is append-only. | Must | The system rejects an update and a delete on the audit table. |
| FR-100 | The audit event holds the decision data. | Must | The event holds the actor, action, target, outcome, reason, metadata, and time. |
| FR-101 | The system records the fixed event set. | Must | The event set covers applications, offers, placements, time, reports, evaluations, completion, accreditation, company approval, documents, roles, overrides, failed logins, and data requests. |
| FR-102 | The audit console is read-only. | Must | The console shows a search, a filter, and a detail view. The console has no edit action. |
| FR-103 | The audit console scopes the rows. | Must | The admin sees all rows. The auditor sees assigned case rows. The adviser sees section rows. The employer and the student see no row. |
| FR-104 | The system keeps the audit log for one academic year after completion. | Must | The system moves the log to the read-only archive after the period. |

The audit event set is:

- `application.submitted`
- `application.status_changed`
- `offer.sent`
- `offer.accepted`
- `offer.declined`
- `offer.withdrawn`
- `placement.created`
- `placement.ended`
- `time_entry.submitted`
- `time_entry.approved`
- `time_entry.rejected`
- `weekly_report.approved`
- `evaluation.submitted`
- `completion.confirmed`
- `accreditation.decided`
- `company_account.approved`
- `company_account.rejected`
- `document.uploaded`
- `document.downloaded`
- `role.changed`
- `admin.override`
- `login.failed`
- `data_subject_request.submitted`
- `data_subject_request.decided`

### 4.14 Notifications

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-105 | The system sends email for the fixed events. | Must | The events cover application submitted, status change, offer sent, offer deadline, offer answer, time entry, weekly report, evaluation, completion, account decision, and expiry warning. |
| FR-106 | The system scopes each email. | Must | The student, employer, adviser, auditor, and admin receive only events in the own scope. |
| FR-107 | The system sends an offer reminder. | Must | The reminder goes to the student before the deadline. |
| FR-108 | The system sends an expiry warning. | Must | The warning goes to the employer and the auditor 30 days before the MOA or accreditation end date. |

The email events are:

- Application submitted: to the employer.
- Application status changed: to the student.
- Offer sent: to the student.
- Offer deadline reminder: to the student.
- Offer accepted or declined: to the employer.
- Time entry submitted: to the employer.
- Time entry decision: to the student.
- Weekly report submitted: to the adviser.
- Weekly report decision: to the student and the employer.
- Evaluation submitted: to the student after both evaluations.
- Completion confirmed: to the student, the employer, and the adviser.
- Account decision: to the employer.
- MOA expiry warning: to the employer and the auditor.
- Accreditation expiry warning: to the employer and the auditor.
- Data subject request decision: to the student.

### 4.15 Privacy and data protection

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| FR-109 | The system shows the privacy notice at first access. | Must | The user reads the notice. The system records the policy version and the time. |
| FR-110 | The user accepts consent. | Must | The consent covers processing, employer document sharing, and platform notices. The system blocks the first action without consent. |
| FR-111 | The system collects only the needed data. | Must | The student import holds no sex and no birthday. The profile shows the school data only. |
| FR-112 | The student submits a data subject request. | Must | The request holds a type and details. The admin reviews it and records a decision. The audit log records the request and the decision. |
| FR-113 | The system keeps the records for one academic year after completion. | Must | The system moves the records to a read-only archive after the period. The admin reads the archive. |
| FR-114 | The system audits document access. | Must | The system records each download with the actor, the file, and the time. |

## 5. Non-functional requirements

| ID | Requirement | Priority | Acceptance |
| --- | --- | --- | --- |
| NFR-001 | The page loads under 2 seconds on the school network. | Must | A test measures the load time on a school-like connection. The p95 stays under 2 seconds. |
| NFR-002 | The system stays available during school hours. | Must | The uptime target is 99.5 percent. A monitor records the uptime. |
| NFR-003 | The first release supports 500 students and 100 companies. | Must | A load test uses the pilot size. The system stays within the response target. |
| NFR-004 | The UI meets WCAG 2.1 AA. | Must | An accessibility audit finds no level A or AA failure. |
| NFR-005 | The UI supports modern browsers. | Must | The UI works on the last two versions of Chrome, Edge, Firefox, and Safari. |
| NFR-006 | The UI uses English only. | Must | The UI text uses English. The docs use English. |
| NFR-007 | The system enforces the security rules. | Must | The system uses MFA for admin and auditor, a 30-minute session, the password rule, and the rate limits in ADR-008. |
| NFR-008 | The system backs up the database each day. | Must | The backup runs each day. The system keeps 7 days. A restore test passes each quarter. |
| NFR-009 | The system keeps the records for one academic year after completion. | Must | The system moves the records to the read-only archive after the period. |
| NFR-010 | The audit write shares the business transaction. | Must | A state change and the audit row commit together. A rollback removes both rows. |
| NFR-011 | The system follows the Data Privacy Act. | Must | The privacy notice, consent, access scope, and retention rules match the law. A review signs off. |
| NFR-012 | The system writes one wide event per action. | Must | The event holds request ID, module, use case, actor ID, role, outcome, and duration. The event holds no personal data. |
| NFR-013 | The system accepts PDF, JPG, and PNG up to 10 MB. | Must | The system rejects another type or a larger file. |
| NFR-014 | The system stores time in UTC and shows the institution time zone. | Must | The database stores UTC. The UI shows the school time zone. The system stores minutes as integers. |

## 6. Data model summary

| Entity | Key data | Main relations |
| --- | --- | --- |
| Institution | Name, time zone | Programs, terms |
| Program | Code, name | Practicum courses, students |
| PracticumCourse | Code, name, default minutes | Program, sections |
| Term | Code, name, start date, end date, state | Sections, postings, placements |
| Section | Code, program, course, term, adviser | Students, enrollments |
| CourseEnrollment | Student, course, term, section, status | Student, section |
| StudentProfile | Student ID, name fields, year level, program, email | User, program, enrollments |
| User | Better Auth record | Role assignment, profile |
| RoleAssignment | Role, status | User |
| Permission | Resource, action | Role permissions |
| RolePermission | Role, permission | Role, permission |
| Company | Name, address, contact, industry, status | Memberships, documents, MOA, cases |
| CompanyMembership | Company, user, status | Company, user |
| CompanyDocument | Type, file, status, expiry | Company, document |
| MOA | File, start date, end date, status | Company, document |
| VerificationCase | Company, program, term, auditor, status, reason | Company, program, term, auditor |
| Accreditation | Case, start date, end date, status | Verification case |
| Posting | Company, program, term, title, slots, dates, deadline, status | Company, program, term |
| Application | Posting, student, status, files, time | Posting, student |
| Interview | Application, date, time, mode, location, notes | Application |
| Offer | Application, status, deadline, reason | Application |
| Placement | Application, student, company, program, course, term, section, adviser, supervisor, dates, hours, status | Application, student, company |
| TimeEntry | Placement, date, start, end, break, task, status | Placement |
| WeeklyReport | Placement, week, file, status | Placement |
| Evaluation | Placement, evaluator, role, status, time | Placement, evaluator |
| EvaluationScore | Evaluation, criterion, score | Evaluation |
| Completion | Placement, employer time, adviser time, form, status | Placement |
| Document | Owner, type, file name, MIME type, size, scan status, key | Owner |
| Notification | User, channel, template, payload, read time, sent time | User |
| OutboxEvent | Type, payload, status, attempts, available time | None |
| AuditEvent | Actor, action, target, outcome, reason, metadata, time | Actor |
| ConsentRecord | User, policy version, time | User |
| DataSubjectRequest | Student, type, details, status, decision, time | Student, admin |

## 7. State machines

### 7.1 Term

`planned` -> `active` -> `closed`.

Only an active term accepts a new course enrollment, posting, or application. A closed term blocks a new time entry. The records stay read-only.

### 7.2 Company account

`pending` -> `approved` or `rejected`.

The admin decides. A rejected company can send a new request.

### 7.3 Company membership

`pending` -> `active` or `revoked`.

The admin approves. The admin can revoke with a reason.

### 7.4 Verification case

`draft` -> `submitted` -> `approved` or `rejected` -> `reopened` -> `submitted`.

The employer opens the case. The auditor decides. The admin reopens a rejected case with a reason.

### 7.5 Accreditation

`pending` -> `active` -> `expired`.

The accreditation starts at the case approval. The end date is the term end date.

### 7.6 Posting

`draft` -> `published` -> `closed` -> `published`.

The employer publishes. The employer closes after the first application. The employer reopens before the deadline.

### 7.7 Application

`submitted` -> `under_review` -> `shortlisted` -> `interview` -> `offered` -> `accepted` or `rejected`.

The application can move to `withdrawn` before acceptance. The employer can reject at any state. The offer expiry returns the application to `shortlisted`.

### 7.8 Offer

`open` -> `accepted`, `declined`, `expired`, or `withdrawn`.

The student accepts or declines. The system expires an open offer after the deadline. The employer withdraws with a reason before acceptance.

### 7.9 Placement

`active` -> `completed` or `ended`.

The employer and the adviser confirm completion. The adviser or the admin ends a placement with a reason.

### 7.10 Time entry

`draft` -> `pending` -> `approved` or `rejected`.

The student edits or deletes a draft. The employer approves or rejects. A rejected entry returns to the student.

### 7.11 Weekly report

`submitted` -> `approved` or `rejected`.

The adviser decides. A rejected report returns to the student.

### 7.12 Evaluation

`draft` -> `submitted` -> `reopened` -> `submitted`.

The evaluator submits. The evaluation locks. The admin reopens with a reason.

### 7.13 Completion

`pending` -> `employer_confirmed` -> `completed`.

The employer confirms first. The adviser confirms second. The system creates the form after both confirmations.

### 7.14 Data subject request

`submitted` -> `under_review` -> `approved` or `rejected`.

The admin reviews and decides. The audit log records the request and the decision.

## 8. Definition of done

- Each Must requirement has a test.
- Each state change writes an audit row in the same transaction.
- Each role has one end-to-end journey test.
- Each report exports CSV and XLSX.
- Each document access uses a signed URL.
- Each override records a reason.
- The accessibility audit passes WCAG 2.1 AA.
- The load test uses 500 students and 100 companies.
- The backup restore test passes.
- The privacy review signs off.

## 9. Out of scope

- Official grade computation.
- Payroll and accounting.
- A learning management system.
- Chat.
- A mobile app.
- A company-branded portal.
- AI features.
- In-app notifications in the first release.
- A journal in the first release.
- Advanced analytics beyond the five reports.
- Multi-institution tenancy.
- A custom role builder. The admin edits the five fixed roles.

## 10. Open questions and review points

Open questions:

- The OJT manual is missing. It may change the hour rules and the document list.
- The school reviews this draft. The review may change the scope or the acceptance criteria.

Accepted risk:

- The initial password is public by design. A later release should force a change.

Reviewed decisions:

- The code holds the program and practicum course lists. The school can review this choice each term.
- The employer opens the accreditation case. The school can review this choice after the pilot.
- The term uses planned, active, and closed states. The school can review the state names.
- The first release uses email only. The school can add in-app messages later.
- The first release uses no journal. The school can add it later.
- The first release uses no official grade. The school keeps the grade in the school system.

## 11. Traceability

| Planning goal                        | Requirements             |
| ------------------------------------ | ------------------------ |
| One company record                   | FR-020 to FR-028         |
| One accreditation                    | FR-029 to FR-035         |
| One posting and application flow     | FR-036 to FR-053         |
| One placement record                 | FR-054 to FR-061         |
| One time and weekly report flow      | FR-062 to FR-073         |
| One evaluation and completion record | FR-074 to FR-087         |
| One document and archive flow        | FR-088 to FR-094         |
| One report set                       | FR-095 to FR-098         |
| One audit trail                      | FR-099 to FR-104, FR-114 |
| One notification flow                | FR-105 to FR-108         |
| One privacy flow                     | FR-109 to FR-114         |
