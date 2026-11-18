# Admin Screen List and Navigation

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- A screen holds one purpose and one main action.
- The screen ID stays stable.
- The record scope is global for the Admin role.
- The permission comes from the matrix (A4).

## 2. Screen list

| ID | Screen | Purpose | Main data | Permission |
| --- | --- | --- | --- | --- |
| ADM-SC-001 | Home | Show the work that waits | Counts, term state, failed notices | report: read |
| ADM-SC-002 | Terms | List the terms | Term code, name, dates, state | term: read |
| ADM-SC-003 | Term form | Create or edit one term | Term fields, state action | term: create, update, state |
| ADM-SC-004 | Sections | List the sections | Section code, program, term, year | section: read |
| ADM-SC-005 | Section form | Create or edit one section | Section fields | section: create, update |
| ADM-SC-006 | Section courses | List the section courses | Section, course, adviser | section_course: read |
| ADM-SC-007 | Section course form | Create or edit one section course | Section, course, adviser | section_course: create, update |
| ADM-SC-008 | Holidays | List and enter the school days off | Term, date, name | term: read, update |
| ADM-SC-009 | Students | List the students and select rows | Student ID, name, program, section, account state | student: read |
| ADM-SC-010 | Student form | Create or edit one student | Nine fields | student: create, update |
| ADM-SC-011 | Student import | Upload, preview, and save a CSV file | Rows, row errors, result | student: import |
| ADM-SC-012 | Staff accounts | List the admin, adviser, and auditor accounts | Name, email, role, state | account: read |
| ADM-SC-013 | Staff invitation | Invite one staff account | Name, email, role | invitation: create |
| ADM-SC-014 | Permission matrix | Set the role cells | Resource, action, role | permission: read, update |
| ADM-SC-015 | Companies | List the companies | Name, status, accreditation | company: read |
| ADM-SC-016 | Company detail | Decide, suspend, and read the company | Company data, documents, membership, cases | company: decide, suspend, reinstate |
| ADM-SC-017 | Memberships | List and decide the membership requests | Employer, company, state | membership: read, decide |
| ADM-SC-018 | Verification cases | List the cases and assign an auditor | Company, program, term, case state, auditor, age | case: read, assign, reopen |
| ADM-SC-019 | Placements | List the placements | Student, company, adviser, dates, hours, state | placement: read, end, move |
| ADM-SC-020 | Audit trail | Read the audit rows for one record | Actor, role, action, target, reason, time, outcome | audit: read |
| ADM-SC-021 | Reports hub | List the five reports | Report name, row count, last update | report: read |
| ADM-SC-022 | Report detail | Read and export one report | Columns, filters, rows | report: read, export |
| ADM-SC-023 | Archive | Read the archived records | Type, date, record | archive: read |
| ADM-SC-024 | Data requests | List and decide the data subject requests | Student, type, state, age | data_request: read, decide |
| ADM-SC-025 | Courses | Set the OJT default hours for one program | Program, code, name, default hours | course: read, update |

## 3. Navigation map

```mermaid
flowchart TD
  HOME[Home] --> TERMS[Terms]
  HOME --> STUDENTS[Students]
  HOME --> COMPANIES[Companies]
  HOME --> PLACEMENTS[Placements]
  HOME --> OUTPUT[Reports and records]
  TERMS --> TERMFORM[Term form]
  TERMS --> SECTIONS[Sections]
  TERMS --> HOLIDAYS[Holidays]
  TERMS --> OJTCOURSES[Courses]
  SECTIONS --> SECTIONFORM[Section form]
  SECTIONS --> COURSES[Section courses]
  COURSES --> COURSEFORM[Section course form]
  STUDENTS --> STUDENTFORM[Student form]
  STUDENTS --> IMPORT[Student import]
  HOME --> STAFF[Staff accounts]
  STAFF --> INVITE[Staff invitation]
  STAFF --> MATRIX[Permission matrix]
  COMPANIES --> COMPANYDETAIL[Company detail]
  COMPANIES --> MEMBERSHIPS[Memberships]
  COMPANIES --> CASES[Verification cases]
  PLACEMENTS --> PLACEMENTDETAIL[Placement detail]
  OUTPUT --> REPORTS[Reports hub]
  OUTPUT --> AUDIT[Audit trail]
  OUTPUT --> ARCHIVE[Archive]
  OUTPUT --> REQUESTS[Data requests]
  REPORTS --> REPORTDETAIL[Report detail]
```

## 4. Entry points and exits

- The home is the entry point after sign-in.
- The top bar holds the role name, the account menu, and the sign-out. The account menu holds Profile, Security, and the theme switch.
- The side menu groups the screens: Setup, People, Companies, Records, Output.
- A list screen opens a detail screen or a form.
- A form returns to the list with the same filter.
- The audit link on a record opens the audit trail with the target filter.
- A deep link checks the permission and the record scope.

## 5. Parked items

- A school record edit screen. The setup command sets the name and the time zone (SYS-DD-017).
- A restore action for the archive. The archive is read-only (SYS-DD-007).
- A print layout. The browser print works (A9).
- An XLSX import. The first release takes CSV only (ADM-DD-001).
