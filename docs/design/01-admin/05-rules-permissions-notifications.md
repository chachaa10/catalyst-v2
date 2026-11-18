# Admin Rules, Permissions, and Notifications

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. Rule enforcement

| Rule | Check | Where | On break |
| --- | --- | --- | --- |
| BR-002 | The admin decides the account, not the evidence | Company detail | The decision control is hidden |
| BR-003 | At most two active admins | Staff invitation | "Two active admins already exist." |
| BR-004 | The setup command runs when no admin can sign in | Setup command | The command refuses |
| BR-006 | The permission names stay fixed | Permission matrix | The cell is not editable |
| BR-009 | The section code holds the program, year, and letter | Section form | "Enter a section code." |
| BR-010 | The section stores the year level | Section form | The field is needed |
| BR-011 | One OJT course for each program. The program sets the year | Section course form | "The section year must match the program OJT year." |
| BR-012 | The course holds the hours | Courses | "Enter the hours." |
| BR-013 | Only an active term takes a new record | Posting, application, placement | The action blocks |
| BR-014 | A closed term keeps the live work open | Term close | The live records stay open |
| BR-015 | An adviser change applies to new placements | Section course form | The live placement keeps the adviser |
| BR-016 | One row for each student ID | Import | The row fails |
| BR-017 | A re-import updates the record | Import | The record updates. The enrollment may change |
| BR-019 | One active term | Term form | The save blocks |
| BR-020 | A rejected company resubmits | Company detail | The state returns to pending |
| BR-021 | One active membership for each employer | Membership decision | "The employer holds an active membership." |
| BR-022 | The override needs the normal guard | Override forms | The save blocks |
| BR-023 | A suspension stops new work | Company detail | The new action blocks |
| BR-024 | A duplicate company name and address blocks | Company detail | The account blocks |
| BR-025 | Six overrides | Override forms | The list is fixed |
| BR-026 | The student record holds nine fields | Student form | The needed fields block |
| BR-027 | Four admin notices | Notice design | The notice is missing |
| BR-029 | One audit row for each change and override | Each save | The transaction rolls back |
| BR-030 | The audit stays for the term plus a year | Archive job | The row stays |
| BR-031 | The clock counts school days | Clocks | A holiday is skipped |
| BR-093 | The student ID holds 8 digits | Student form | "Enter 8 digits for the student ID." |
| BR-096 | The evidence sits on the company. The case points to it | Company detail | The file is not copied |
| BR-097 | A sensitive read writes an audit row | Each sensitive read | The read writes the row |
| BR-098 | The import refuses a live placement | Import | The row fails |
| BR-099 | A suspension cancels an open offer and application | Company detail | The state changes |
| BR-100 | A deactivation ends the live work | Account deactivation | The work ends with a reason |
| BR-101 | The hours sum across the placements in the term | Progress report | The total sums |
| BR-102 | One row for each notice | Notice send | The row is missing |
| BR-104 | The record archives one year after the placement end | Archive job | The record stays |
| BR-105 | The completion form holds the full evidence | Completion | The form is incomplete |

## 2. Permissions applied

| Screen | View | Create | Edit | Approve | Hidden or disabled |
| --- | --- | --- | --- | --- | --- |
| Home | Counts | - | - | - | A resend is hidden without `report: read` |
| Terms | All | Term | Term | State | - |
| Sections | All | Section | Section | - | - |
| Section courses | All | Section course | Adviser | - | - |
| Courses | All | - | Hours | - | The save is hidden without `course: update` |
| Holidays | All | Holiday | Holiday | - | - |
| Students | All | Student | Student | - | The import needs `student: import` |
| Student import | - | Import | - | - | The save is disabled on a row error |
| Staff accounts | All | Invitation | - | Deactivate | The admin invite is disabled at two admins |
| Permission matrix | All | - | Cell | - | The save is disabled on a lockout |
| Companies | All | - | - | Account, suspend, reinstate | The evidence decision is hidden |
| Company detail | All | - | - | Account, suspend, reinstate | The MOA decision is hidden |
| Memberships | All | - | - | Approve, reject, revoke | - |
| Verification cases | All | - | - | Assign, reopen | The case decision is hidden |
| Placements | All | - | - | End, move | The hours edit is hidden |
| Audit trail | All | - | - | - | The page is read-only |
| Reports | All | - | - | - | The export needs `report: export` |
| Archive | All | - | - | - | The restore is hidden |
| Data requests | All | - | - | Approve, reject | - |

The admin does not decide a MOA, a company document, or an accreditation. The control is hidden, not disabled.

## 3. Notifications received

| Event | When | Template |
| --- | --- | --- |
| Company submission | The employer submits a company | N-ADM-01 |
| Membership request | The employer asks to join | N-ADM-02 |
| Expiry warning | 30 days before a MOA or accreditation end | N-ADM-03 |
| Data request | The student submits a request | N-ADM-04 |
| Staff invitation | The admin invites a person | N-ID-01 |
| Failed notice | A notice fails three times | The home count |

## 4. Reports and exports

| Report | Filters | Export |
| --- | --- | --- |
| Student progress | Term, program, section course, company, completion | CSV |
| Company engagement | Term, program, accreditation, MOA end | CSV |
| Adviser workload | Term, adviser, section course | CSV |
| Accreditation and compliance | Term, program, case state, auditor, end date | CSV |
| Admin global | Term, program | CSV |

Each export uses the current filter. The cap is 50,000 rows.

## 5. Audit entries

| Action | Row |
| --- | --- |
| Term create or state | Actor, role, action, target, time, outcome |
| Section or section course change | Actor, role, action, target, old adviser, new adviser, reason |
| Course hours change | Actor, role, action, target, old hours, new hours, outcome |
| Student create, import, or update | Actor, role, action, target, row count, outcome |
| Account create, invite, or deactivate | Actor, role, action, target, reason |
| Permission update | Actor, role, action, target role, cell, outcome |
| Company or membership decision | Actor, role, action, target, reason, outcome |
| Case assign, reassign, or reopen | Actor, role, action, target, old auditor, new auditor, reason |
| Placement end or move | Actor, role, action, target, reason, old adviser, new adviser |
| Evaluation reopen | Actor, role, action, target, reason |
| Completion override | Actor, role, action, target, reason, guard result |
| Data request decision | Actor, role, action, target, reason, action taken |
| Sensitive read | Actor, role, action, target, time, outcome |
| Denied action | Actor, role, action, target, reason, outcome |

## 6. Data touched

| Data item | Read | Write |
| --- | --- | --- |
| Term, holiday, section, section course, course | Yes | Yes |
| Student, enrollment | Yes | Yes |
| Account, role assignment, permission, invitation | Yes | Yes |
| Company, membership, company document, MOA | Yes | Company and membership only |
| Verification case, accreditation | Yes | Assign, reopen only |
| Posting | Yes | No |
| Application, interview, offer | Yes | No |
| Placement | Yes | End, move only |
| Time entry, weekly report | Yes | No |
| Evaluation, completion | Yes | Reopen, override only |
| Announcement | Yes | No |
| File | Yes | No |
| Notification, audit event, outbox event | Yes | Audit and outbox by the system |
| Report | Yes | No |
| Data subject request | Yes | Decide |
