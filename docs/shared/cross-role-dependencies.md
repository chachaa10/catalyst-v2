# Cross-Role Dependencies

Role: shared (all roles)
Last updated: 2026-11-25
Status: Draft

## 1. How to read this file

- An entry with the prefix XR is a cross-role item.
- An XR entry names the roles, the conflict, and the status.
- An entry is Open until one owner confirms a decision.
- A resolved entry links to the role decision that settles it.
- This file holds no full workflow. Link to the role file for detail.

## 2. Hand-off map

| From | To | Work that changes hands |
| --- | --- | --- |
| Admin | OJT Adviser | Roster and adviser assignments. A transfer keeps submitted records and decisions. |
| OJT Adviser | Student | Orientation, current templates, and the adviser-signed endorsement. |
| OJT Adviser | Student | The school-approved hours target for the student’s program and the effect of any change. |
| Employer representative | Company Auditor | Proof of registration and proof that the person can act for the company. |
| Company | Student | Signed company acceptance form and completed MOA. |
| Student | OJT Adviser | Initial folder for clearance. |
| Supervisor | Student | Signed WARs and the PEF after the adviser signs it. |
| Student | OJT Adviser | Signed WARs for hours checks and the completed Narrative Report for the final decision. |
| OJT Adviser | Student | Clearance, recorded hours, and the Narrative Report decision. |

Source: [LCC OJT workflow](lcc-ojt-workflow.md). The old conflict entries below record earlier decisions and do not replace the current workflow.

## 3. Shared records and the owner of each fact

## 4. Cross-role triggers

## 5. Conflicts to resolve

These entries come from `docs/_archive/`. Each entry needs one owner decision. Fourteen entries are settled, and the status line names the decision.

### XR-001 MOA decision owner

Roles: Admin, Company Auditor

Archive: The admin approves or rejects a MOA record. The auditor checks the MOA during accreditation.

Gap: No rule states who decides that a MOA is valid.

Why it matters: A student cannot start without a valid MOA. Two decision owners can disagree.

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

Roles: Admin, OJT Adviser, Company Auditor

Current rule: Admin OJT reports show totals by program, term, and OJT status. The earlier five-report list does not set release scope. See the [current role workflows](../README.md#2-first-release-guidance).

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

### XR-009 The OJT year

Roles: Admin, Student

Rule: One OJT course belongs to each program. The program sets the OJT year. BS Civil Engineering is year 3. All other programs are year 4.

Status: Resolved. Decision: [ADM-D-037](../01-admin/decision-log-d-records-and-schedules.md#adm-d-037-one-ojt-course).

Source: ADM-D-008, archive/requirements.md, archive/domain-glossary.md

### XR-010 Default hours source

Roles: OJT Adviser, Student

Rule: Any adviser assigned to a program can set its school-approved hours target. The target applies to all students in that program who did not complete OJT.

Status: Resolved. Decision: [ADM-D-039](../01-admin/decision-log.md#adm-d-039-program-hours-target).

### XR-011 Hours across placements

Roles: Student, OJT Adviser

Current rule: Sum recorded hours from signed WARs across the student’s placements in the same term. Keep the hours of completed placements. A replacement WAR does not count twice.

### XR-012 Weekly report order and employer comment

Roles: OJT Adviser, Student

Current rule: The adviser records hours from signed WARs. A company supervisor signs the WAR outside Catalyst. Employer comments are not part of portal review.

### XR-013 Completion override scope

Roles: Admin, OJT Adviser

Current rule: Admin can assign a replacement adviser. Admin cannot clear the folder, record hours, or decide the final report. See [ADM-D-038](../01-admin/decision-log.md#adm-d-038-school-setup-and-access).

### XR-014 Term close and late completion

Roles: Admin, Student, OJT Adviser

Current rule: The term close stops new work as set out in the [Admin workflows](../01-admin/03-workflows-and-status-flows.md). An active placement can still submit WARs and finish OJT.

### XR-015 Supervisor identity

Roles: Employer, Student, OJT Adviser

Current rule: The company supervisor needs no Catalyst account to sign a WAR or to evaluate and sign the PEF. The adviser records hours and decides the Narrative Report.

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

Status: Resolved. Decisions: [ADM-D-031](../01-admin/decision-log-d-records-and-schedules.md#adm-d-031-the-deactivation-effects) and [EMP-D-016](../04-employer/decision-log.md#emp-d-016-one-company-queue). EMP-D-016 replaces the earlier rule for Employer accounts.

### XR-020 The student view of the evaluation

Roles: Student, OJT Adviser

Current rule: The school uses one signed PEF. Catalyst does not release two evaluations or show the official grade.

## 6. Earlier hand-off questions

### XR-017 Student account creation

Roles: Admin, Student

Archive: The import creates the student account and the enrollment (ADM-D-011). The student sets the first password through a one-time link (STU-D-008).

Request: The admin imports the data first, selects rows, then creates an invitation with the student ID and a generated password.

Gap: Two account paths and one credential rule.

Status: Resolved. Decision: [ADM-D-025](../01-admin/decision-log-d-records-and-schedules.md#adm-d-025-staged-student-accounts) and [STU-D-013](../03-student/decision-log-b-hours-and-records.md#stu-d-013-the-first-sign-in-credential).

| Item | Current rule | Source |
| --- | --- | --- |
| ADM-OQ-004 | Refuse the import row while the student has an active placement. | [ADM-D-029](../01-admin/decision-log-d-records-and-schedules.md#adm-d-029-the-re-import-with-a-live-placement) |
| ADM-OQ-010 | Suspension cancels open applications and offers with a reason. Active placements continue. | [ADM-D-030](../01-admin/decision-log-d-records-and-schedules.md#adm-d-030-the-suspension-with-an-open-offer) |

See [Employer workflows](../04-employer/03-workflows-and-status-flows.md) for loss of representative access. See [school pilot inputs](lcc-ojt-template-review.md#3-items-for-lcc-to-confirm-before-the-pilot) for open school questions.
