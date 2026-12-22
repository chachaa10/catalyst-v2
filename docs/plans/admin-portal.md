# Admin portal

Use the [cross-role specification](../specification/SYSTEM_OVERVIEW.md) for shared behavior. [Audit D1–D22](../specification/DECISION_REGISTER.md) supersede conflicting interview answers.

All eight interview rounds are complete through Q69. The [work breakdown](admin-portal-wbs.md) and [gap tracker](admin-portal-open-gaps.md) describe future work. No implementation is approved.

## Purpose

Admin prepares LCC accounts and academic records, assigns staff and resolves administrative requests. Students should know who their Adviser is and which requirements apply before starting OJT.

## Authority already established

| Area | Admin work | Boundary |
| --- | --- | --- |
| Students | Maintain institutional records, enrollment and protected corrections. Verify replacement email. | Students edit personal contact details and preferences. Private journals stay private. |
| Staff | Invite OJT Advisers and Company Auditors. Maintain institutional identity and assignments. | Company Representatives register separately. One representative per company and one company per representative. |
| Companies | Monitor status and reassign verification work to an Auditor. | Only the Company Auditor decides verification and representative replacement. No routine posting moderation, complaints or company suspension in release one. |
| Academics | Maintain programs, terms, sections, defaults and program assignments by term. | Only the assigned Adviser handles MOA coverage, evidence, WAR, overtime, PEF and completion. No Admin termination or change of host. |
| Communications | Publish school-wide or to selected academic audiences. Resolve recipients at publication. | Advisers publish within assigned scope. No acknowledgment tracking. |
| Oversight | View aggregate internship counts only. Keep individual enrollment and assignment management separate. | No PEF scores in Admin reports, automated reports or analytics dashboards. |

## Semester workflow

1. Prepare the term, program, OJT course and sections. For BSIS use IS 181, fourth year, first semester, six units. Record 486 required hours, 430 for automatic PEF eligibility and 500 maximum credit. Preserve actual hours. Other programs need their own confirmed rules.
2. Set default hours. Preserve any justified program-wide Adviser override separately. Validate threshold ≤ target ≤ applicable credit ceiling. Lock all three together before the semester starts. No individual exceptions or post-lock edits. Apply the same checks to copied settings.
3. Require a section on new enrollment. Assign one Adviser per program and term, covering all current and future sections. Prevent overlapping owners and section overrides.
4. Repair missing legacy sections through Admin. Where a program lacks an Adviser, allow otherwise eligible applications, offer acceptance, external requests and initial uploads. Require assignment for academic decisions and deployment.
5. At semester close, preserve unfinished placements, original Adviser and locked hours. A new enrollment alone never changes placement ownership. Explicit reassignment preserves history and removes the former Adviser's access to transferred work.

## Staff continuity

Keep at least one active Company Auditor after initial setup. On deactivation revoke access immediately, release unfinished reviews to the shared queue and preserve their history. Admin may reassign a review without deciding its outcome. Complete the Q3 Adviser handoff before deactivation.

## Round 1 decisions

| ID | Status | Scope |
| --- | --- | --- |
| Q1 A | Confirmed | One active Admin with documented school recovery. |
| Q2 A | Confirmed | One role per staff account. No role switching. |
| Q3 A | Confirmed | Reassign all dependent students, including unfinished placements from earlier terms, before deactivating an Adviser. |
| Q4 A + B | Confirmed | Show aggregate counts such as enrolled, deployed and completed students. Required hours belong to program configuration. No individual placement or completion status, rendered hours, pending requirements, files or scores, including through exports and drill-downs. |
| Q5 A | Confirmed | Show company information, verification status, aggregate placement and recruitment counts. Exclude individual application histories and posting details. |
| Q6 B | Confirmed | Provide a dedicated read-only System Health page. Monitoring does not grant technical configuration privileges. |

Admin TOTP, no self-deactivation, no self-archive and no self-approval of protected corrections are the [requirements baseline](../requirements/Catalyst-Functional-Requirements-v6.md#admin). See Q15 for recovery.

## Round 2 account decisions

| ID | Decision |
| --- | --- |
| Q7–9 revised by Audit D6 | Admin creates students individually or by bulk import using personal email. Verify activation link, set permanent password, sign in and complete required email OTP. No initial temporary password. |
| Q10–11 | Provision one Admin at deployment with controlled handover. Invite only Advisers and Company Auditors with predefined roles. Student and staff invitations expire three days from dispatch. |
| Q12 | Admin can deactivate or reactivate a student with a required reason and audit trail. |
| Q13, Q13.1 A | Automatically deactivate six calendar months after official graduation. Block graduation with incomplete required OJT, including imports. Use graduation date, never semester end or OJT completion. Preserve limited historical access during the interval under the [Student plan](student-portal.md). |
| Q14 | Support self-service reset links and Admin-assisted temporary passwords for school-managed accounts. Keep initial activation separate from recovery. |
| Q15 | The sole Admin uses recovery codes, with school-authorized technical recovery if codes are unavailable. |
| Q16 | Admin assistance for Company Representatives is limited to account recovery. No deactivation, reactivation or verification decisions. |

## Round 3 academic setup

| ID | Decision |
| --- | --- |
| Q17 A | Preload all 13 programs listed in the historical requirements for Admin validation and editing. |
| Q18 A | Maintain one OJT course per program per curriculum with code, title, units, year, semester and required hours. |
| Q19 A | Chosen for simplicity under delegated discretion. Admin sets required hours before offering OJT. Reuse confirmed settings without assuming a universal default. Retain the justified pre-lock Adviser override. |
| Q20 C | The assigned OJT Adviser configures program PEF eligibility hours and maximum credited hours. Admin sets required hours. |
| Q21 A | First Semester, Second Semester and Mid Year. |
| Q22 A | One active institutional term at a time. Prepare future terms in advance. |
| Q23 C | Use Upcoming, Active, Closed and Archived. Activate and close automatically by configured dates with manual Admin override. Preserve the single-active-term rule, pre-semester hours lock and unfinished internships. |
| Q24 A | Preview and edit copies of program and course settings, hours, PEF thresholds, credit caps and section structures for an Upcoming term. Respect Q20 ownership. Exclude students, enrollments, assignments and internship records. |

## Round 4 enrollment and activation

| ID | Decision |
| --- | --- |
| Q25–26 | Accept CSV and XLSX. Provide downloadable templates with sample entries. |
| Q27–28 | Select one academic year and semester per upload. Require eight-digit student ID, first and last names, personal email, program, year level and section. Middle name and extension are optional. During onboarding require missing birthday and gender once and a phone number. Address and postal code are optional. |
| Q29–30 | Require preview and confirmation. Show new, returning, invalid and duplicate rows with reasons. Block the entire batch until corrected. Revalidate and commit sections, accounts and enrollments together. No partial writes or emails on failure. |
| Q31 | Match returning students by ID and validate identity. Preserve account and history. Flag conflicts and duplicate enrollments. Never resend initial activation just because an existing student re-enrolls. |
| Q32–33 | A blank section is invalid. For a supplied but unknown section, preview creation and require Admin confirmation before commit. Generate names from program, year and section (BSIS4A). |
| Q34–36 | Support Enrolled, Inactive, Graduated and Withdrawn. Allow individual and bulk section corrections with history. Preserve ongoing Adviser responsibility. Use official enrollment imports without automatic promotion. |
| Q37 | At confirmation choose immediate or later activation sending. Handle failures and sender limits through the delivery queue. |

### Email delivery safeguards

Use the [notification delivery rules](notification-matrix.md#activation-email-delivery). Show batch counts and affected rows in import history, with sender-wide interruptions in System Health. Q37.6 confirms that delivery failures leave imported accounts and enrollments intact. Retry only the affected emails. Deferred batches wait for Admin release. Issue activation links at dispatch so queued time does not consume the three-day validity period.

| ID | Confirmed behavior |
| --- | --- |
| Q37.1 A + C | Admin can change the daily bulk email limit in Settings. Default to 400. Respect sender restrictions even if the chosen limit is higher. System Health remains read-only. |
| Q37.2 | Automatically retry temporary failures, pause and resume on quota limits, flag invalid addresses, surface authentication failures and resume pending jobs after restart without repeating accepted sends. Escalate repeated failures. |
| Q37.3 A | Start the three-day activation window at dispatch. |
| Q37.4 | Import history shows totals, accepted, queued, retry and correction counts. Show failed recipients, allow corrections, individual and bulk retries, and expired invitation reissue. |
| Q37.5 | Prioritize OTP and recovery, then time-sensitive recruitment and academic notices, then invitations, then general announcements. |

## Round 5 staff and assignments

| ID | Confirmed decision |
| --- | --- |
| Q38–39 B | Require employee ID, first and last names, email and role. Middle and extension names are optional. Accept personal or institutional staff email. Staff supply contact number and photo in their profile. |
| Q41 revised by Audit D2.1 | Select academic term, program and Adviser. Preview all covered sections and students before confirmation. No section-level grants. |
| Q42 B, Q43 A | Show the current Adviser, require a reason and explicit replacement confirmation. Preserve history and pending work. |
| Q44 | Notify both Advisers and affected students. Notification does not restore former access. |
| Q47 | Staff statuses are Invited, Active, Deactivated and Archived. Allow resending expired invitations. |

### Confirmed access rules

- Q40 A. Allow program assignments during Upcoming and Active terms. Preserve separate handoffs for unfinished placements from closed terms.
- Q45 A. Activation grants access to the existing school-wide Auditor queue without a second Admin action. Auditors still claim individual reviews.
- Q46 B. For manual reassignment show only company name, current Auditor and review status on the existing verification page. Exclude evidence and decision controls.
- Q48 A. Reactivation restores login only. Require explicit new program assignments.

## Round 6 decisions for corrections, privacy and audit

Audit access excludes individual internship files and company evidence.

| ID | Decision |
| --- | --- |
| Q49 A | Use existing school records first for identity corrections. Request supporting evidence only when those records are insufficient. |
| Q50 A | Return incomplete requests for clarification under the same reference. Preserve the original submission and reasons. |
| Q51 A | Allow Admin to correct school entry errors directly with a source, reason, audit entry and notice. Preserve email verification and prohibit self-approval. |
| Q52 confirmed | No handler is available. Omit privacy request intake, tracking, decisions and contact settings from release one. Keep the privacy notice and ordinary account corrections. Use synthetic data for demos. School responsibility for real data remains unresolved. |
| Q53 confirmed | Keep audit logs read-only. Limit Admin audit searches to administrative operations, security, configuration, delivery and access events. Exclude private contents and credentials. |
| Q54 A | Allow filtered CSV audit exports with a reason and an audit entry, subject to the same visibility rules. |

## Round 7 decisions

| ID | Confirmed behavior |
| --- | --- |
| Q55 | Target students, Advisers and Auditors school-wide or by role. Filter students by academic year, semester, program, year and section. Exclude Company Representatives from internal broadcasts. |
| Q56 | Support titles, content, attachments, drafts, immediate and scheduled publication, Edited labels and archiving. Resolve recipients at publication. No acknowledgment tracking. |
| Q57 revised by Audit D11 and D17 | Normal announcements default to in-app with optional email. Important notices require an email attempt. Admin announcements are one-way. |
| Q58 C | No dedicated Reports page. Export filtered enrollment and Adviser assignment lists from their respective pages. Show aggregate recruitment, deployment and completion counts on the dashboard without individual drill-downs. |
| Q59 A | Offer CSV and XLSX for operational exports. Keep audit exports CSV only. |
| Q60 | Read-only System Health shows email service, daily bulk usage against the configured limit, queued and failed emails, background processing, database connectivity, file storage usage and last successful backup. Display Unknown for unavailable metrics. |
| Q61 A | In-app alerts only for email outages, exhausted limits, repeated delivery failures, stopped processing, low storage and failed backups. Alert once per unresolved issue. |

## Round 8 decisions

| ID | Confirmed behavior |
| --- | --- |
| Q62 revised by Audit D19 | Default to the active term. Count distinct students under their original OJT enrollment for Enrolled, With Placement, Deployed and Completed. Include both paths. Verified Week 1 establishes deployment. No drill-downs or charts. |
| Q63 | Link to programs without Advisers, pending account corrections, failed activation emails and unresolved system alerts. |
| Q64 | Use the sidebar below. Put notifications, profile and sign out in the header. |
| Q65 B | Keep the [centralized Archive](../specification/ROLE_PERMISSIONS.md#archive-and-exports). Filter by type and date, search, show reason and actor, log eligible restoration and prohibit permanent deletion. |
| Q66 | Settings contains My Profile, Account Security, Email Configuration (daily bulk limit) and a read-only permission matrix for all five roles. |
| Q67 | Edit photo and contact number only. Protect name, employee ID and account email through authorized recovery. Role and status are system-controlled. |
| Q68 | Require authenticator-based TOTP. Support password changes, authenticator management, replacement recovery codes, active devices, last activity, signing out other sessions and reauthentication for sensitive changes. |
| Q69 | Apply the release exclusions below. |

### Sidebar

| Destination | Contents |
| --- | --- |
| Dashboard | Term totals and action items |
| Students | Student Records, Enrollments, Bulk Import |
| Staff | Staff Accounts, Adviser Assignments |
| Academics | Academic Terms, Programs, OJT Courses, Sections |
| Companies | Company Directory, Verification Assignments |
| Account Corrections | Requests and clarification history |
| Announcements | Drafts, scheduled and published notices |
| Archive | Centralized historical records |
| System Health | Read-only service status |
| Audit Logs | Search and filtered CSV export |
| Settings | Profile, security, email and permissions |

### First-release exclusions

Exclude multiple active Admins, custom roles or permissions, individual internship monitoring, internship evidence access, Admin company approval, placement termination or transfer, dedicated Admin Reports, privacy request management, advanced analytics, server or database administration and AI administration features. Omit standalone Placements and Messages pages. Keep clarification within each correction request. Operational reports authorized for other roles remain in scope.

## Related decisions

See [Student](student-portal.md), [Company Representative](employer-portal.md), [Company Auditor](company-auditor-portal.md), [OJT Adviser](ojt-adviser-portal.md), [BSIS baseline](bsis-ojt-cross-role-draft.md) and [permissions](permissions-and-visibility.md).
