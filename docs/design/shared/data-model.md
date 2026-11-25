# Data Model

Scope: shared (Part A3)
Last updated: 2026-11-18
Status: Earlier design for reference

This is an earlier record design, not a first-release schema plan. Start with the [LCC workflow](../../shared/lcc-ojt-workflow.md) and [Architecture](../../architecture.md) before you design or change records.

## 1. How to read this model

- A data item (DM-xxx) is one stored thing.
- Each item holds its owner module, its main fields, and its links.
- The model holds the fields that the plan names.
- A field that the plan does not name is marked "design".
- The key rules sit in section 6. The retention rules sit in section 7.

## 2. Data item index

| ID | Item | Owner | Purpose |
| --- | --- | --- | --- |
| DM-001 | User | identity | One account |
| DM-002 | Role assignment | identity | One active role for one user |
| DM-003 | Permission | identity | One role, resource, and action |
| DM-004 | Invitation | identity | One one-time link |
| DM-005 | Session | identity | One signed-in browser |
| DM-006 | School | academics | The school name and time zone |
| DM-007 | Holiday | academics | One school day off |
| DM-008 | Term | academics | One academic period |
| DM-009 | Program | academics | One program code and name |
| DM-010 | Practicum course | academics | One OJT course for each program, and its minutes |
| DM-011 | Section | academics | One class group |
| DM-012 | Section course | academics | One course and one adviser |
| DM-013 | Enrollment | academics | One student in one section course |
| DM-014 | Student | students | One student record |
| DM-015 | Data subject request | privacy | One privacy request |
| DM-016 | Company | organizations | One company record |
| DM-017 | Membership | organizations | One employer and one company |
| DM-018 | Company document | organizations | One licence, registration, or MOA |
| DM-019 | Verification case | verification | One company, program, and term |
| DM-020 | Case evidence | verification | One document in one case |
| DM-021 | Accreditation | verification | One valid period |
| DM-022 | Posting | internships | One open place |
| DM-023 | Application | applications | One student and one posting |
| DM-024 | Interview | applications | One interview record |
| DM-025 | Offer | applications | One offer to one student |
| DM-026 | Placement | placements | One student at one company |
| DM-027 | Time entry | placements | One work block |
| DM-028 | Weekly report | placements | One week and one revision |
| DM-029 | Evaluation | placements | One evaluator and five scores |
| DM-030 | Completion | placements | The two signatures and the form |
| DM-031 | Announcement | placements | One message to one section course |
| DM-032 | File | documents | One stored file and its facts |
| DM-033 | Notification | notifications | One notice and its delivery |
| DM-034 | Audit event | audit | One change or override |
| DM-035 | Outbox event | platform | One side effect that waits |
| DM-036 | Skill | matching | One controlled skill |
| DM-037 | Student skill | matching | One skill on one student |
| DM-038 | Posting skill | matching | One skill on one posting |
| DM-039 | Match feedback | matching | One student signal on one posting |
| DM-040 | Match setting | matching | The weights, the bands, and the switch |

## 3. Entity detail

### 3.1 Identity

| ID | Item | Main fields |
| --- | --- | --- |
| DM-001 | User | id, email, password hash, name, state, created at |
| DM-002 | Role assignment | id, user, role, granted at, revoked at |
| DM-003 | Permission | id, role, resource, action, allowed, updated at, updated by |
| DM-004 | Invitation | id, email, role, token hash, expires at, used at, invited by |
| DM-005 | Session | id, user, token, created at, expires at, ip, user agent |

### 3.2 School and academics

| ID | Item | Main fields |
| --- | --- | --- |
| DM-006 | School | id, name, time zone |
| DM-007 | Holiday | id, term, date, name |
| DM-008 | Term | id, code, name, start date, end date, state |
| DM-009 | Program | id, code, name |
| DM-010 | Practicum course | id, program, code, name, default hours |
| DM-011 | Section | id, term, program, code, year level |
| DM-012 | Section course | id, section, course, adviser |
| DM-013 | Enrollment | id, student, term, section course, state, started at, ended at |

### 3.3 Student and privacy

| ID | Item | Main fields |
| --- | --- | --- |
| DM-014 | Student | id, student ID, first name, middle name, surname, extension name, year level, program, section course, email, account, city, work mode preference, state |
| DM-015 | Data subject request | id, student, type, details, state, decision reason, decided by, decided at |

### 3.4 Company and verification

| ID | Item | Main fields |
| --- | --- | --- |
| DM-016 | Company | id, name, address, contact name, contact email, contact phone, industry, website, description, state, created by |
| DM-017 | Membership | id, employer, company, state, requested at, decided at, decided by, reason |
| DM-018 | Company document | id, company, kind, file, valid from, valid to, state |
| DM-019 | Verification case | id, company, program, term, state, assigned auditor, decision reason, failed item, decided at |
| DM-020 | Case evidence | id, case, company document |
| DM-021 | Accreditation | id, company, program, term, case, start date, end date, state |

### 3.5 Work

| ID | Item | Main fields |
| --- | --- | --- |
| DM-022 | Posting | id, company, program, title, description, slots, filled, conditions, location, work mode, start date, end date, deadline, state, close reason |
| DM-023 | Application | id, posting, student, state, resume file, cover letter file, applied at, withdraw count |
| DM-024 | Interview | id, application, date, time, mode, location, note |
| DM-025 | Offer | id, application, deadline, state, reason, sent at, answered at |
| DM-026 | Placement | id, student, company, program, course, section course, adviser of record, supervisor name, start date, end date, course hours, state, end reason, ended at |
| DM-027 | Time entry | id, placement, date, start time, end time, break minutes, task, minutes, state, decision reason, decided by, decided at |
| DM-028 | Weekly report | id, placement, week start, week end, revision, file, state, submitted at, late flag, employer comment, adviser reason, decided at |
| DM-029 | Evaluation | id, placement, evaluator role, five scores, comment, state, submitted at |
| DM-030 | Completion | id, placement, approved hours, evaluation summaries, names, employer confirmed at, adviser confirmed at, state, snapshot |
| DM-031 | Announcement | id, adviser, section course, title, body, end date, state, posted at, removed at |

### 3.6 Platform

| ID | Item | Main fields |
| --- | --- | --- |
| DM-032 | File | id, owner type, owner id, storage key, original name, size, declared type, detected type, uploaded by, uploaded at, state |
| DM-033 | Notification | id, recipient, template, channel, status, sent at, error, related type, related id |
| DM-034 | Audit event | id, actor, role, action, target type, target id, reason, outcome, at, request id |
| DM-035 | Outbox event | id, type, payload, state, tries, next try, created at, processed at |

### 3.7 Matching

| ID | Item | Main fields |
| --- | --- | --- |
| DM-036 | Skill | id, name, category, state |
| DM-037 | Student skill | id, student, skill, added at |
| DM-038 | Posting skill | id, posting, skill |
| DM-039 | Match feedback | id, student, posting, kind, reason, at |
| DM-040 | Match setting | id, weights, bands, enabled, updated at, updated by |

The student record holds the city and the work mode preference. The student picks up to 10 skills. The posting holds up to 10 skills.
The match setting holds the five weights, the three bands, and the on/off switch. The admin edits it.

The placement copies the course hours, the adviser of record, the student name, and the company name at the start. It also copies the program and the section course code (SYS-DD-005).
The completion form copies the approved hours, the two evaluation summaries, the names, and the two dates at the adviser confirmation.

## 4. Relationships

### 4.1 Academic core

```mermaid
erDiagram
  SCHOOL ||--o{ TERM : holds
  TERM ||--o{ HOLIDAY : pauses
  TERM ||--o{ SECTION : holds
  PROGRAM ||--o{ SECTION : groups
  PROGRAM ||--o{ COURSE : holds
  SECTION ||--o{ SECTION_COURSE : has
  COURSE ||--o{ SECTION_COURSE : fills
  SECTION_COURSE ||--o{ ENROLLMENT : holds
  STUDENT ||--o{ ENROLLMENT : joins
```

### 4.2 Work core

```mermaid
erDiagram
  COMPANY ||--o{ MEMBERSHIP : has
  COMPANY ||--o{ COMPANY_DOCUMENT : holds
  COMPANY ||--o{ VERIFICATION_CASE : opens
  VERIFICATION_CASE ||--o{ CASE_EVIDENCE : points
  COMPANY_DOCUMENT ||--o{ CASE_EVIDENCE : used
  VERIFICATION_CASE ||--o| ACCREDITATION : grants
  COMPANY ||--o{ POSTING : opens
  POSTING ||--o{ APPLICATION : receives
  STUDENT ||--o{ APPLICATION : sends
  APPLICATION ||--o| OFFER : gets
  APPLICATION ||--o{ INTERVIEW : gets
  APPLICATION ||--o| PLACEMENT : starts
  PLACEMENT ||--o{ TIME_ENTRY : logs
  PLACEMENT ||--o{ WEEKLY_REPORT : reports
  PLACEMENT ||--o{ EVALUATION : scores
  PLACEMENT ||--o| COMPLETION : closes
```

### 4.3 Matching

```mermaid
erDiagram
  SKILL ||--o{ STUDENT_SKILL : picked
  STUDENT ||--o{ STUDENT_SKILL : holds
  SKILL ||--o{ POSTING_SKILL : tagged
  POSTING ||--o{ POSTING_SKILL : needs
  STUDENT ||--o{ MATCH_FEEDBACK : gives
  POSTING ||--o{ MATCH_FEEDBACK : receives
```

## 5. Status fields

| Record | Values | Who changes it |
| --- | --- | --- |
| User | invited, pending_approval, active, deactivated | Admin, employer registration |
| Term | planned, active, closed | Admin |
| Student | active, inactive, superseded | Admin |
| Data subject request | submitted, approved, rejected | Admin |
| Company | pending, approved, rejected, suspended | Admin |
| Membership | pending, active, revoked | Admin |
| Verification case | draft, submitted, approved, rejected, closed_unapproved | Employer, Auditor, system |
| Accreditation | active, expired | Auditor, system |
| Posting | draft, published, closed | Employer |
| Application | submitted, under_review, shortlisted, interview, offered, accepted, rejected, withdrawn | Employer, Student, system |
| Offer | open, accepted, declined, expired, withdrawn | Employer, Student, system |
| Placement | live, ended, completed | Student, Admin, system |
| Time entry | draft, pending, approved, rejected | Student, Employer |
| Weekly report | submitted, approved, rejected, superseded | Student, Adviser |
| Evaluation | draft, submitted | Evaluator, Admin |
| Completion | pending, employer_confirmed, completed | Employer, Adviser |
| Announcement | posted, removed, expired | Adviser, system |
| Skill | active, retired | Admin |
| File | uploaded, checking, ready, rejected | System |
| Notification | queued, sent, failed | System |
| Outbox event | pending, processing, done, failed | System |

The case state "closed_unapproved" is new. It records BR-090, where the term ends before the decision. The status sets follow SYS-DD-007.

## 6. Keys and invariants

- Every record holds one internal time-ordered ID. The screen never shows it.
- A business key stays unique and indexed.
- One active role for each user.
- One active term.
- One active student record for each student ID.
- One active membership for each employer.
- One active enrollment for each student and term.
- One active application for each posting and student.
- One open offer for each application.
- One live placement for each student.
- One evaluation for each placement and evaluator role.
- One completion for each placement.
- One weekly report revision for each placement, week, and revision number.
- One section code for each term.
- One permission for each role, resource, and action.
- One skill name for each skill.
- One student skill for each student and skill.
- One posting skill for each posting and skill.
- One active match setting.
- One match feedback for each student, posting, and kind.
- A student ID holds eight digits. The value stays unique among active records.
- A program change marks the old student record "superseded" and creates a new record with the same student ID (BR-063).
- A time entry overlaps no other entry. A day holds at most 16 hours.
- A posting filled count never passes its slots.
- A file storage key stays unique.

Prisma does not declare partial unique indexes and check constraints. Add them in SQL migrations. The keys follow SYS-DD-006.

## 7. Retention and archive

- A live record stays in its table.
- A placement record, its files, its evaluations, and its reports move to the archive one academic year after the placement end (BR-104).
- The audit trail moves to the archive after the term plus one academic year (BR-030).
- The archive is a state on the row. The row holds an archive time and a reason.
- The archive screen reads only. No restore action.
- A hard delete applies to an expired invitation and an unused session only.
- The archive follows SYS-DD-007.
- A data subject request can remove contact data. It does not remove the academic record. The decision sits in A11.

## 8. Open questions and risks

- SYS-OQ-106: Does a data subject request remove a record that the retention rule keeps? Decided in A11.
- Risk: The partial unique indexes need raw SQL. A missed index lets a second active record exist.
- Risk: The student ID is unique among active records. A superseded record keeps the same value, so a query must filter the state.
- Risk: The archive grows in the same table. The archive query needs an index on the archive time.
- Risk: The placement snapshot copies names. A name correction does not reach an old form. The school must accept that.
