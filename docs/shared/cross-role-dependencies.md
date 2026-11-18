# Cross-Role Dependencies

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- An entry with the prefix XR is a cross-role item.
- An XR entry names the roles, the conflict, and the status.
- An entry is Open until one owner confirms a decision.
- A resolved entry links to the role decision that settles it.
- This file holds no full workflow. Link to the role file for detail.

## 2. Hand-off map

## 3. Shared records and the owner of each fact

## 4. Cross-role triggers

## 5. Conflicts to resolve

These entries come from `docs/_archive/`. Each entry needs one owner decision. Fourteen entries are settled, and the status line names the decision.

### XR-001 MOA decision owner

Roles: Admin, Company Auditor

Archive: The admin approves or rejects a MOA record. The auditor checks the MOA during accreditation.

Gap: No rule states who decides that a MOA is valid.

Why it matters: A posting needs a valid MOA. Two decision owners can disagree.

Status: Resolved. Decision: [ADM-D-002](../01-admin/decision-log-a-setup-and-access.md#adm-d-002-moa-and-company-document-owner).

Source: archive/requirements.md, archive/role-matrix.md, archive/admin-pages.md

### XR-002 Company document decision owner

Roles: Admin, Company Auditor

Archive: The admin approves the company account. The auditor reviews verification documents in an assigned case. The company document record holds a reviewer field.

Gap: No rule states who approves each company document.

Why it matters: A rejected licence can block a company after the account is approved.

Status: Resolved. Decision: [ADM-D-002](../01-admin/decision-log-a-setup-and-access.md#adm-d-002-moa-and-company-document-owner).

Source: archive/requirements.md, archive/role-matrix.md, archive/database.dbml

### XR-003 Admin account count and exit path

Roles: Admin

Archive: The school has two named admins. The setup command refuses to run when an admin exists. The admin screen cannot create an admin. A third admin needs a code or data change.

Gap: No path exists for an admin who leaves or loses access.

Why it matters: A single admin cannot recover a lost admin account.

Status: Resolved. Decision: [ADM-D-003](../01-admin/decision-log-a-setup-and-access.md#adm-d-003-admin-account-count-and-recovery).

Source: archive/decisions.md, archive/requirements.md, archive/admin-pages.md

### XR-004 Report set and names

Roles: Admin

Archive: The requirements list five reports. The admin page plan lists the same five reports. The reports lane note lists six reports with different names.

Gap: The count and the names differ.

Why it matters: The report list changes the work and the acceptance criteria.

Status: Resolved. Decision: [ADM-D-004](../01-admin/decision-log-a-setup-and-access.md#adm-d-004-report-set).

Source: archive/requirements.md, archive/admin-pages.md, archive/admin-lanes/reports.md

### XR-005 Admin page set and route names

Roles: Admin

Archive: The admin page plan uses `/admin/verification-cases` and `/admin/reports/student-progress`. The lane notes use `/admin/verification` and `/admin/reports/[slug]`.

Gap: Two route maps exist.

Why it matters: One route map must govern the build and the tests.

Status: Resolved. Decision: out of scope. This plan uses page names, not web addresses. A route map is a build detail.

Source: archive/admin-pages.md, archive/admin-lanes/reports.md, archive/admin-lanes/companies.md

### XR-006 Student sign-in identifier

Roles: Student, Admin

Archive: The student signs in with the student ID. The account record uses an email as the unique sign-in name. The student email is optional.

Gap: No rule states what a student types at sign-in.

Why it matters: A student without an email cannot sign in under the current rule.

Status: Resolved. Decision: [ADM-D-006](../01-admin/decision-log-a-setup-and-access.md#adm-d-006-student-sign-in-and-email).

Source: archive/requirements.md, archive/decisions.md, archive/database.dbml

### XR-007 Student email need

Roles: Student, Admin, Employer

Archive: The student import treats the email as optional. The apply step needs an email. The email sends every student notice.

Gap: The import rule and the apply rule disagree.

Why it matters: A student without email cannot apply and receives no notice.

Status: Resolved. Decision: [ADM-D-006](../01-admin/decision-log-a-setup-and-access.md#adm-d-006-student-sign-in-and-email).

Source: archive/requirements.md

### XR-008 Section code and year level

Roles: Admin, OJT Adviser

Archive: The section code holds the program code, the year level, and the section letter, for example `BSIS4A`. The section record holds the program, the term, and the code. It holds no year level.

Gap: The year level sits inside the code and outside the record.

Why it matters: A year-level change breaks the link between the code and the student.

Status: Resolved. Decision: [ADM-D-007](../01-admin/decision-log-a-setup-and-access.md#adm-d-007-section-code).

Source: archive/requirements.md, archive/decisions.md, archive/database.dbml

### XR-009 OJT1 and OJT2 year level

Roles: Admin, Student

Archive: A program holds the courses `OJT1` and `OJT2`. The student needs the correct year level to apply. No rule maps a course to a year level.

Gap: The mapping is missing.

Why it matters: The admin cannot tell which course a third-year student needs.

Status: Resolved. Decision: [ADM-D-008](../01-admin/decision-log-a-setup-and-access.md#adm-d-008-ojt-mapping-and-hours-source).

Source: archive/requirements.md, archive/domain-glossary.md

### XR-010 Default hours source

Roles: Admin, Student

Archive: The glossary says the program supplies the default OJT hours. The course record holds the default minutes. The placement copies the course minutes.

Gap: One number has three owners.

Why it matters: A change in one place does not reach the other two.

Status: Resolved. Decision: [ADM-D-008](../01-admin/decision-log-a-setup-and-access.md#adm-d-008-ojt-mapping-and-hours-source).

Source: archive/domain-glossary.md, archive/database.dbml, archive/requirements.md

### XR-011 Hours across placements

Roles: Student, OJT Adviser, Admin

Archive: A student can end a placement and start a new one in the same term. Approved hours stay with the old placement. Completion checks the approved minutes of the placement.

Gap: No rule states whether the course total sums the placements in one term.

Why it matters: The course total can fall short even when the student worked enough hours.

Status: Resolved. Decision: [ADM-D-032](../01-admin/decision-log-d-records-and-schedules.md#adm-d-032-the-hours-across-placements).

Source: archive/requirements.md

### XR-012 Weekly report order and employer comment

Roles: Employer, OJT Adviser, Student

Archive: The employer comments on the weekly report. The adviser approves the report after the comment.

Gap: No rule states what happens when the employer does not comment.

Why it matters: A silent employer blocks the adviser queue and the student completion.

Status: Resolved. Decision: [ADV-D-003](../02-ojt-adviser/decision-log-a-setup.md#adv-d-003-weekly-report-order).

Source: archive/requirements.md, archive/domain-glossary.md

### XR-013 Completion override scope

Roles: Admin, Employer, OJT Adviser

Archive: Completion needs both evaluations. The admin override note needs one employer evaluation only.

Gap: Two guards exist for one action.

Why it matters: The weaker guard lets an incomplete record pass.

Status: Resolved. Decision: [ADM-D-016](../01-admin/decision-log-b-academics-and-accounts.md#adm-d-016-override-scope).

Source: archive/requirements.md, archive/admin-lanes/companies.md

### XR-014 Term close and late completion

Roles: Admin, Student, OJT Adviser

Archive: A closed term blocks a new time entry. The records stay read-only. A student can reach the term end with short hours or with one missing evaluation.

Gap: No rule states the recovery path.

Why it matters: A student can lose a completion with no stated remedy.

Status: Resolved. Decision: [ADM-D-009](../01-admin/decision-log-b-academics-and-accounts.md#adm-d-009-term-states).

Source: archive/requirements.md, archive/admin-build-goal.md

### XR-015 Supervisor identity

Roles: Employer, Student, Admin

Archive: The placement holds a supervisor name as free text. The employer approves each time entry.

Gap: No rule states whether the supervisor signs in.

Why it matters: The person who approves hours may hold no account. The audit trail then names the employer only.

Status: Resolved. Decision: [EMP-D-010](../04-employer/decision-log-b-applications-and-placement.md#emp-d-010-the-supervisor).

Source: archive/requirements.md, archive/database.dbml

### XR-016 Notification record and channel

Roles: Admin, all roles

Archive: The first release sends email only. The notification record holds a read time and a status.

Gap: The read time suggests an in-app inbox that the scope excludes.

Why it matters: A field without a purpose adds work and confusion.

Update: ADV-D-017 adds a portal announcement board, so the portal holds one in-app list.

Status: Resolved. Decision: [ADM-D-033](../01-admin/decision-log-d-records-and-schedules.md#adm-d-033-the-notification-record).

Source: archive/requirements.md, archive/database.dbml

### XR-018 Where the company evidence lives

Roles: Employer, Company Auditor, Admin

Gap: The employer uploads the licence, the registration, and the MOA. The plan does not state whether a file sits on the company record or on the case.

Why it matters: One file in two places can disagree at audit.

Status: Resolved. Decision: [ADM-D-027](../01-admin/decision-log-d-records-and-schedules.md#adm-d-027-where-the-evidence-lives).

### XR-019 The deactivation effects

Roles: Admin, Student, Employer, OJT Adviser

Gap: ADM-D-019 gives the admin a deactivation with a reason. The plan does not state what happens to an open application, a live placement, or a pending offer.

Why it matters: A deactivation can leave a placement with no actor.

Status: Resolved. Decision: [ADM-D-031](../01-admin/decision-log-d-records-and-schedules.md#adm-d-031-the-deactivation-effects).

### XR-020 The student view of the evaluation

Roles: Student, Employer, OJT Adviser

Gap: The adviser sees the employer scores after the adviser submits (BR-046). The plan does not state when the student sees the two sets of scores.

Why it matters: A student can finish a placement with no view of the scores.

Status: Resolved. Decision: [ADM-D-034](../01-admin/decision-log-d-records-and-schedules.md#adm-d-034-the-student-evaluation-view).

## 6. Unresolved hand-offs

### XR-017 Student account creation

Roles: Admin, Student

Archive: The import creates the student account and the enrollment (ADM-D-011). The student sets the first password through a one-time link (STU-D-008).

Request: The admin imports the data first, selects rows, then creates an invitation with the student ID and a generated password.

Gap: Two account paths and one credential rule.

Status: Resolved. Decision: [ADM-D-025](../01-admin/decision-log-d-records-and-schedules.md#adm-d-025-staged-student-accounts) and [STU-D-013](../03-student/decision-log-b-hours-and-records.md#stu-d-013-the-first-sign-in-credential).

| Item | Hand-off | Target role |
| --- | --- | --- |
| ADM-OQ-004 | A re-import can move a student who holds a live placement | OJT Adviser |
| ADM-OQ-006 | An employer switch can remove the reader of an old placement | Employer |
| ADM-OQ-010 | A suspension can leave an open offer | Employer |
