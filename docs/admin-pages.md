# Admin pages

Status: Draft for review Last updated: 2026-11-11

## 1. Purpose

This document plans the admin workspace for the OJT portal. It covers the route map, the page inventory, the page anatomy, the states, the permissions, and the build phases. It changes no code. `docs/requirements.md` remains the source of truth for behavior.

## 2. Scope

The plan covers the admin workspace under `/admin`. It covers the navigation, the list pages, the detail pages, the forms, the decisions, and the feedback states.

The plan does not cover the visual design system, the code implementation, or the student, adviser, employer, and auditor workspaces.

## 3. Access model

- The `(admin)` route group checks the admin role in `+layout.server.ts`.
- The page hides an action when the admin lacks the permission.
- The server action checks the same permission.
- The admin sees all records.
- The UI is not a security boundary.
- The system creates exactly one admin.
- The seed reads the admin email and password from the environment.
- The admin email is `catalyst.jobportal@gmail.com`.
- The password stays out of this document.
- The admin changes the password at first login.
- The admin uses MFA.
- The role service rejects a second admin.

## 4. Navigation shell

The admin workspace uses a persistent left sidebar. The top bar shows the admin identity, the MFA state, and the sign-out action. The breadcrumbs show the group, the list, and the item. A form page shows `Group > List > New`.

| Group      | Pages                                            |
| ---------- | ------------------------------------------------ |
| Overview   | Dashboard                                        |
| People     | Students, Advisers, Auditors                     |
| Academics  | Terms, Sections, Catalog                         |
| Placements | Placements                                       |
| Companies  | Companies, Memberships, MOAs, Verification cases |
| Decisions  | Approvals                                        |
| Reports    | Reports                                          |
| Governance | Permissions, Audit, Archive, Data requests       |
| Settings   | Profile, Security                                |

The sidebar collapses to a drawer on a small screen. The tables become card lists below 768px. The reports keep a horizontal scroll.

## 5. Standard page shells

### 5.1 List page

The list page includes a title, a short description, a primary action, a filter bar, a table, a total count, and a load-more control. The page also includes a loading skeleton, an empty state, an error panel, a not-found state, and a forbidden state.

### 5.2 Detail page

The detail page includes a header with the title, the status, and the primary actions. It includes a summary band, a tab set, a related-record area, and a breadcrumb trail. The Audit tab appears on every detail page.

### 5.3 Form page

The form page includes a title, a field group, inline validation, a cancel action, and a save action. A destructive action opens a confirmation dialog. A successful save shows a toast and returns to the detail page.

### 5.4 Approval page

The approval page includes the queue tabs, the queue table, the item detail link, the decision form, the reason field, and the audit note. The page opens the entity detail for the evidence.

### 5.5 Import page

The import page includes three steps. Step 1 uploads the file and offers the template. Step 2 validates the rows and shows the errors. Step 3 confirms the import and shows the result.

## 6. Route map

| Route | Page | Group | Phase |
| --- | --- | --- | --- |
| `/admin` | Dashboard | Overview | A |
| `/admin/students` | Student list | People | A |
| `/admin/students/new` | Student create | People | A |
| `/admin/students/import` | Student import | People | A |
| `/admin/students/[id]` | Student detail | People | A |
| `/admin/advisers` | Adviser list | People | A |
| `/admin/advisers/new` | Adviser create | People | A |
| `/admin/advisers/[id]` | Adviser detail | People | A |
| `/admin/auditors` | Auditor list | People | A |
| `/admin/auditors/new` | Auditor create | People | A |
| `/admin/auditors/[id]` | Auditor detail | People | A |
| `/admin/terms` | Term list | Academics | A |
| `/admin/terms/new` | Term create | Academics | A |
| `/admin/terms/[id]` | Term detail | Academics | A |
| `/admin/sections` | Section list | Academics | A |
| `/admin/sections/new` | Section create | Academics | A |
| `/admin/sections/[id]` | Section detail | Academics | A |
| `/admin/catalog` | Catalog | Academics | A |
| `/admin/placements` | Placement list | Placements | B |
| `/admin/placements/[id]` | Placement detail | Placements | B |
| `/admin/companies` | Company list | Companies | B |
| `/admin/companies/[id]` | Company detail | Companies | B |
| `/admin/memberships` | Membership list | Companies | B |
| `/admin/moas` | MOA list | Companies | B |
| `/admin/moas/[id]` | MOA detail | Companies | B |
| `/admin/verification-cases` | Case list | Companies | B |
| `/admin/verification-cases/[id]` | Case detail | Companies | B |
| `/admin/approvals` | Approval inbox | Decisions | B |
| `/admin/reports` | Report hub | Reports | C |
| `/admin/reports/student-progress` | Student progress | Reports | C |
| `/admin/reports/company-engagement` | Company engagement | Reports | C |
| `/admin/reports/adviser-workload` | Adviser workload | Reports | C |
| `/admin/reports/accreditation-compliance` | Accreditation and compliance | Reports | C |
| `/admin/reports/global` | Admin global | Reports | C |
| `/admin/permissions` | Permission matrix | Governance | A |
| `/admin/audit` | Audit console | Governance | C |
| `/admin/archive` | Archive | Governance | C |
| `/admin/data-requests` | Data request list | Governance | C |
| `/admin/data-requests/[id]` | Data request detail | Governance | C |
| `/admin/settings/profile` | Profile | Settings | A |
| `/admin/settings/security` | Security | Settings | A |

## 7. Page inventory

### 7.1 Dashboard

The dashboard shows the counts, the alerts, the quick actions, and the recent audit events. A card links to the filtered list or the queue.

| Card | Source | Phase |
| --- | --- | --- |
| Pending company accounts | Companies with status `PENDING` | B |
| Pending memberships | Memberships with status `PENDING` | B |
| MOAs expiring in 30 days | MOAs with an end date in 30 days | B |
| Rejected cases | Cases with status `REJECTED` | B |
| Pending data requests | Data requests with status `SUBMITTED` or `UNDER_REVIEW` | C |
| Placements ending in 14 days | Active placements with an end date in 14 days | B |
| Active terms | Terms with state `ACTIVE` | A |
| Recent audit events | The last 10 audit events | C |

The quick actions include Create student, Import students, Create term, Create section, and Review approvals. The dashboard ships in Phase A with the account and academic cards. A later phase adds its card.

### 7.2 People

#### 7.2.1 Students

| Item | Detail |
| --- | --- |
| Columns | Student ID, Name, Program, Year, Section, Term, Placement status, Account status |
| Filters | Search, term, program, section, year, status |
| Actions | View, Edit, Reset password, Deactivate |
| Primary | Create student, Import students |
| Detail tabs | Overview, Enrollment, Placement, Documents, Audit |
| Phase | A |

The create form includes the student ID, the first name, the middle name, the surname, and the extension name. It also includes the year level, the program, the practicum course, the term, the section, and an optional email.

The edit form includes the name, the year level, the program, the practicum course, the term, the section, and the email. The student ID stays read-only.

The initial password is the student ID plus `lcc`. The import result shows the rule, not a credentials file.

#### 7.2.2 Advisers

| Item        | Detail                                                     |
| ----------- | ---------------------------------------------------------- |
| Columns     | Name, Email, Sections, Students, Active placements, Status |
| Filters     | Search, term, section, status                              |
| Actions     | View, Edit, Deactivate                                     |
| Primary     | Create adviser                                             |
| Detail tabs | Overview, Sections, Workload, Audit                        |
| Phase       | A                                                          |

The create form includes the first name, the middle name, the surname, the email, and a temporary password. The edit form includes the name and the status. The email stays read-only.

The temporary password shows once. The adviser changes it at first login. The admin can reset it later.

#### 7.2.3 Auditors

| Item        | Detail                                         |
| ----------- | ---------------------------------------------- |
| Columns     | Name, Email, Open cases, Decided cases, Status |
| Filters     | Search, status                                 |
| Actions     | View, Edit, Deactivate                         |
| Primary     | Create auditor                                 |
| Detail tabs | Overview, Cases, Audit                         |
| Phase       | A                                              |

The create form includes the first name, the middle name, the surname, the email, and a temporary password. The edit form includes the name and the status. The email stays read-only.

### 7.3 Academics

#### 7.3.1 Terms

| Item        | Detail                                            |
| ----------- | ------------------------------------------------- |
| Columns     | Code, Name, Start, End, State, Sections, Students |
| Filters     | Search, state                                     |
| Actions     | View, Edit, Change state                          |
| Primary     | Create term                                       |
| Detail tabs | Overview, Sections, Placements, Audit             |
| Phase       | A                                                 |

The create and edit forms include the code, the name, the start date, the end date, and the state. A state change opens a confirmation dialog and records a note.

#### 7.3.2 Sections

| Item        | Detail                                                     |
| ----------- | ---------------------------------------------------------- |
| Columns     | Code, Program, Course, Term, Adviser, Students, Placements |
| Filters     | Search, term, program, course, adviser                     |
| Actions     | View, Edit, Reassign adviser                               |
| Primary     | Create section                                             |
| Detail tabs | Overview, Students, Placements, Audit                      |
| Phase       | A                                                          |

The create form includes the code, the program, the practicum course, the term, and the adviser. The edit form includes the code and the adviser. The program, the course, and the term stay read-only after creation.

The section detail shows the student roster from the import. The admin assigns or reassigns the adviser. The page does not edit the roster.

#### 7.3.3 Catalog

| Item | Detail |
| --- | --- |
| Columns | Program code, Program name, Course code, Course name, Default hours |
| Actions | None |
| Phase | A |

The Catalog stays read-only. The program and course lists live in code. The page shows the fixed codes and the default course hours.

### 7.4 Placements

| Item | Detail |
| --- | --- |
| Columns | Student, Company, Program, Section, Adviser, Start, End, Approved hours, Status |
| Filters | Search, term, program, section, company, adviser, status |
| Actions | View |
| Detail tabs | Overview, Time entries, Weekly reports, Evaluations, Completion, Documents, Audit |
| Detail actions | End placement, Reopen evaluation, Override completion, Download completion form |
| Phase | B |

The placement detail is the admin override hub. The admin does not edit a time entry or a weekly report. The admin ends a placement with a reason and an effective date. The admin reopens an evaluation with a reason. The admin overrides a completion with a reason. The download action records an audit event.

### 7.5 Companies

#### 7.5.1 Companies

| Item | Detail |
| --- | --- |
| Columns | Name, Status, Accreditation, MOA, Members, Postings, Placements |
| Filters | Search, status, program, term, accreditation |
| Actions | View, Approve, Reject, Suspend |
| Primary | None |
| Detail tabs | Overview, Documents, Memberships, MOAs, Cases, Postings, Placements, Audit |
| Phase | B |

The company detail is the company hub. The admin approves the account, rejects the account with a reason, or suspends the account with a reason. The auditor decides the accreditation. The admin reopens a rejected case from the case detail.

#### 7.5.2 Memberships

| Item    | Detail                                         |
| ------- | ---------------------------------------------- |
| Columns | Employer, Company, Requested, Status, Decision |
| Filters | Search, status, company                        |
| Actions | View, Approve, Reject                          |
| Phase   | B                                              |

The membership list shows the employer join requests. The View action opens the company detail. The admin approves with an optional note or rejects with a reason.

#### 7.5.3 MOAs

| Item        | Detail                                              |
| ----------- | --------------------------------------------------- |
| Columns     | Company, File, Starts, Expires, Status, Uploaded by |
| Filters     | Search, status, expiry, company                     |
| Actions     | View, Approve, Reject, Download                     |
| Detail tabs | Overview, Document, Decision, Audit                 |
| Phase       | B                                                   |

The MOA detail shows the file, the dates, the company, and the decision history. The admin approves with an optional note or rejects with a reason. The download action records an audit event.

#### 7.5.4 Verification cases

| Item        | Detail                                                 |
| ----------- | ------------------------------------------------------ |
| Columns     | Company, Program, Term, Auditor, Status, Decision date |
| Filters     | Search, status, program, term, auditor                 |
| Actions     | View, Reopen                                           |
| Detail tabs | Overview, Evidence, Decision, Audit                    |
| Phase       | B                                                      |

The auditor owns the case decision. The admin reads the case and reopens a rejected case with a reason. The admin does not approve a case.

### 7.6 Decisions

#### 7.6.1 Approvals

| Item | Detail |
| --- | --- |
| Tabs | Company accounts, Memberships, MOAs, Data requests, Rejected cases |
| Columns | Item, Submitted by, Submitted, Age, Status, Action |
| Decision | Open the entity detail, review the evidence, approve or reject with a reason |
| Bulk approve | No |
| Phase | B |

The inbox is the one place for pending work. The Rejected cases tab lists rejected verification cases for a reopen decision. The Data requests tab links to the request detail. The queue shows the count and the age.

### 7.7 Reports

The Reports group includes a hub and five report pages. The hub lists the five reports with a short description and a link.

| Report | Route | Phase |
| --- | --- | --- |
| Student progress | `/admin/reports/student-progress` | C |
| Company engagement | `/admin/reports/company-engagement` | C |
| Adviser workload | `/admin/reports/adviser-workload` | C |
| Accreditation and compliance | `/admin/reports/accreditation-compliance` | C |
| Admin global | `/admin/reports/global` | C |

The shared filters include term, program, section, company, and date range. The columns follow FR-095 to FR-098. The page shows the last updated time and the row count. The export offers CSV and XLSX.

### 7.8 Governance

#### 7.8.1 Permissions

The permission matrix includes a role selector, the resource rows, the action columns, a save bar, and an audit note. The action columns come from the permission catalogue. The page does not invent an action.

The save action rejects a change that removes the last admin access permission. The page shows the changed count before the save. The audit log records the change.

#### 7.8.2 Audit

| Item    | Detail                                                           |
| ------- | ---------------------------------------------------------------- |
| Filters | Actor, role, action, target type, target ID, outcome, date range |
| Columns | Time, Actor, Role, Action, Target, Outcome, Reason               |
| Detail  | A side panel with the full event and a link to the target        |
| Export  | None                                                             |
| Phase   | C                                                                |

The audit console stays read-only. The side panel keeps the list in view.

#### 7.8.3 Archive

| Item    | Detail                                      |
| ------- | ------------------------------------------- |
| Filters | Entity type, date range, search             |
| Columns | Entity type, Entity ID, Archived at, Reason |
| Detail  | A read-only payload panel                   |
| Restore | None                                        |
| Phase   | C                                           |

The archive stays read-only. The admin reads an archived record. The page does not restore a record.

#### 7.8.4 Data requests

| Item        | Detail                                          |
| ----------- | ----------------------------------------------- |
| Columns     | Student, Type, Submitted, Status, Decision date |
| Filters     | Search, status, type                            |
| Actions     | View, Decide                                    |
| Detail tabs | Overview, Decision, Audit                       |
| Phase       | C                                               |

The decision form includes approve or reject, a reason, and the action taken. The page records the decision and the audit event. The school can refuse a deletion when a retention rule applies.

### 7.9 Settings

#### 7.9.1 Profile

The profile page shows the name, the email, and the role. The email is `catalyst.jobportal@gmail.com`. The email stays read-only. The name is editable.

#### 7.9.2 Security

The security page includes the password change, the MFA setup, and the active sessions. The seeded admin changes the password at first login. The admin can reset the MFA factor and revoke a session.

## 8. Detail tabs

| Entity | Tabs |
| --- | --- |
| Student | Overview, Enrollment, Placement, Documents, Audit |
| Adviser | Overview, Sections, Workload, Audit |
| Auditor | Overview, Cases, Audit |
| Term | Overview, Sections, Placements, Audit |
| Section | Overview, Students, Placements, Audit |
| Company | Overview, Documents, Memberships, MOAs, Cases, Postings, Placements, Audit |
| Verification case | Overview, Evidence, Decision, Audit |
| MOA | Overview, Document, Decision, Audit |
| Data request | Overview, Decision, Audit |
| Placement | Overview, Time entries, Weekly reports, Evaluations, Completion, Documents, Audit |

## 9. Forms and decisions

| Form | Fields | Validation | Audit |
| --- | --- | --- | --- |
| Student create | Student ID, name, year level, program, course, term, section, optional email | Needed fields, unique student ID, active term, section match | Account created |
| Student edit | Name, year level, program, course, term, section, email | Active term, section match | Account updated |
| Student import | XLSX or CSV | Template, row rules, duplicate student ID | Import result |
| Adviser create | Name, email, temporary password | Unique email, password policy | Account created |
| Adviser edit | Name, status | Status transition | Account updated |
| Auditor create | Name, email, temporary password | Unique email, password policy | Account created |
| Auditor edit | Name, status | Status transition | Account updated |
| Term create | Code, name, start, end, state | Unique code, date order | Term created |
| Term edit | Code, name, start, end, state | Date order, state transition | Term updated |
| Section create | Code, program, course, term, adviser | Unique code per term, active term | Section created |
| Section edit | Code, adviser | Unique code per term, adviser active | Section updated |
| Company approve | Optional note | Company status `PENDING` | Company approved |
| Company reject | Reason | Reason needed | Company rejected |
| Company suspend | Reason | Reason needed | Company suspended |
| Membership approve | Optional note | Membership status `PENDING` | Membership approved |
| Membership reject | Reason | Reason needed | Membership rejected |
| MOA approve | Optional note | MOA status `PENDING` | MOA approved |
| MOA reject | Reason | Reason needed | MOA rejected |
| Case reopen | Reason | Case status `REJECTED` | Case reopened |
| Placement end | Reason, effective date | Active placement | Placement ended |
| Evaluation reopen | Reason | Submitted evaluation | Evaluation reopened |
| Completion override | Reason | Completion status | Completion overridden |
| Account deactivate | Reason | Active account | Account deactivated |
| Password reset | Confirmation | Active account | Password reset |
| Data request decide | Approve or reject, reason, action taken | Open request | Request decided |
| Term state change | Confirmation, note | Allowed transition | Term state changed |
| Permission save | Role, resource, action | Last admin access guard | Permission changed |

## 10. States and feedback

| Page | States |
| --- | --- |
| List | Loading skeleton, empty with next action, error with retry, not found, forbidden |
| Detail | Loading, not found, forbidden, error, empty tab |
| Form | Idle, validating, saving, success, error, conflict |
| Import | Upload, validating, row errors, ready, importing, done |
| Approval | Pending, deciding, success, conflict, error |
| Reports | Loading, empty, error, exporting, exported |
| Mobile | Card list, drawer, horizontal report scroll |

A successful action shows a toast. A field error appears below the field. A destructive action opens a confirmation dialog. A conflict shows the current state and a refresh action.

## 11. Permissions

| Actor    | Access          |
| -------- | --------------- |
| Admin    | All admin pages |
| Adviser  | No admin page   |
| Auditor  | No admin page   |
| Employer | No admin page   |
| Student  | No admin page   |

The group layout checks the admin role. The page hides an action when the admin lacks the permission. The server action checks the same permission. The system creates exactly one admin. The role service rejects a second admin. The permission matrix cannot remove the last admin access permission.

## 12. Phase map

| Phase | Pages |
| --- | --- |
| A | Dashboard, Students, Advisers, Auditors, Terms, Sections, Catalog, Permissions, Profile, Security |
| B | Companies, Memberships, MOAs, Verification cases, Approvals, Placements, Dashboard company cards |
| C | Reports, Audit, Archive, Data requests, Dashboard data request and audit cards |

## 13. Build order

1. Admin group, sidebar, top bar, breadcrumbs, and the role guard.
2. Profile and Security.
3. Dashboard with the account and academic cards.
4. Student list, create, detail, and import.
5. Adviser list, create, and detail.
6. Auditor list, create, and detail.
7. Term list, create, detail, and state change.
8. Section list, create, detail, and adviser reassignment.
9. Catalog.
10. Permission matrix.
11. Company list and detail.
12. Membership list.
13. MOA list and detail.
14. Verification case list and detail.
15. Approval inbox.
16. Placement list and detail.
17. Placement tabs and override actions.
18. Report hub and five reports.
19. Audit console.
20. Archive.
21. Data request list and detail.
22. Dashboard later cards.

## 14. Open questions

- The exact report columns follow FR-095 to FR-098. The report owner confirms the final columns.
- The exact permission catalogue comes from the seed. The matrix lists the catalogue.
- The OJT manual may change the section rules.
- The data request action depends on the school privacy process.
- The visual design system is outside this document.
- The admin email is a role account. The school may change it.

## 15. Traceability

| Requirement      | Page                                                 |
| ---------------- | ---------------------------------------------------- |
| FR-001           | Students, Advisers, Auditors                         |
| FR-004, FR-005   | Create forms, Import, Password reset, Security       |
| FR-007           | Permissions                                          |
| FR-008           | Security                                             |
| FR-010           | Student, Adviser, Auditor detail                     |
| FR-011           | Audit                                                |
| FR-012, FR-013   | Catalog                                              |
| FR-014           | Terms                                                |
| FR-015           | Sections                                             |
| FR-016, FR-017   | Student import                                       |
| FR-018, FR-019   | Student detail                                       |
| FR-020 to FR-026 | Companies, Memberships, MOAs                         |
| FR-029 to FR-033 | Verification cases, Approvals                        |
| FR-050 to FR-058 | Placements                                           |
| FR-059 to FR-070 | Placement detail                                     |
| FR-071 to FR-080 | Placement detail, Evaluation reopen                  |
| FR-081 to FR-087 | Placement detail, Completion override, form download |
| FR-088 to FR-094 | Company and placement documents, Archive             |
| FR-095 to FR-098 | Reports                                              |
| FR-099 to FR-104 | Audit                                                |
| FR-105 to FR-108 | Email only. No admin page.                           |
| FR-109 to FR-114 | Data requests, Security                              |
