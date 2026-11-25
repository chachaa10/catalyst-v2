# Business Rules, Part A

Role: shared (all roles)
Last updated: 2026-11-25
Status: Draft

The [LCC workflow](lcc-ojt-workflow.md) and [permissions matrix](../design/shared/permissions-matrix.md) govern this release. A rule marked Retired does not apply.

## 1. Identity and access rules

### BR-003 Two active admins

An existing admin invites a replacement admin, and the system keeps at most two active admin accounts.

Source: ADM-D-003. Affects: XR-003. Date: 2026-11-18.

### BR-004 Setup command resets a lost admin

The setup command resets a lost admin account when no active admin can sign in.

Source: ADM-D-003. Affects: XR-003. Date: 2026-11-18.

### BR-006 Fixed permission names

The permission matrix holds a fixed list of resource and action names, and the admin sets each pair on or off for each role.

Source: ADM-D-005. Affects: ADM-US-020. Date: 2026-11-18.

### BR-007 Student ID sign-in

A student signs in with the student ID.

Source: ADM-D-006. Affects: XR-006, STU-US-001. Date: 2026-11-18.

### BR-008 One email at import

The student import needs one email for notices.

Source: ADM-D-006. Affects: XR-007, ADM-US-002. Date: 2026-11-18.

### BR-018 Staff invitation link

The admin invites each admin, adviser, and auditor account by email with a one-time link that expires in 48 hours.

Source: ADM-D-012. Affects: ADM-OQ-001. Date: 2026-11-18.

### BR-022 Override guard

The Admin records a reason for an exception. They cannot clear the initial folder, record hours, or decide the final report.

Source: ADM-D-038. Affects: XR-013. Date: 2026-11-25.

### BR-025 Six overrides

The old list does not grant access to reopen a PEF or recruitment review, or to override completion. See ADM-D-038 for the current Admin scope.

### BR-032 Adviser owns the weekly decisions

The adviser owns student progress and the weekly report decisions for the assigned section courses.

Source: ADV-D-001. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-033 Only the current adviser of record

Only the current adviser of record reads and approves a placement.

Source: ADV-D-002. Affects: ADM-D-010. Date: 2026-11-18.

### BR-039 Adviser read scope

Revised. The adviser reads submitted clearance, signed WAR, and Narrative Report records in their scope. The student’s journals and WAR drafts stay private.

Source: ADV-D-008. Affects: ADV-OQ-005, ADM-D-002. Date: 2026-11-18.

### BR-080 Employer password

The employer sets the password at registration. Company Auditor approval of the company and representative controls recruitment access.

Source: EMP-D-011. Affects: EMP-OQ-006. Date: 2026-11-18.

### BR-084 Auditor verifies

Revised. The auditor makes separate recruitment decisions for the company and for each representative.


Source: AUD-D-001. Affects: AUD-WF-001. Date: 2026-11-18.

### BR-085 Case assignment

Each Review Request has one assigned auditor. An authorized auditor can read evidence in an unclaimed request before claim (AUD-D-009).


Source: AUD-D-002. Affects: ADM-D-019. Date: 2026-11-18.

## 2. Company and agreement rules

### BR-001 Auditor decides the evidence

The Company Auditor decides proof of registration and representative authority for companies that recruit in Catalyst. The adviser checks the student’s sealed MOA in the initial folder (ADV-D-020).


Source: ADM-D-002. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-002 Auditor decides recruitment access

The Company Auditor approves or rejects the company and the Employer representative. The Admin does not repeat the approval.

Source: ADM-D-002. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-020 Company resubmission

The submitter corrects returned evidence in the same Review Request. Log each submission. Reserve rejection for a request that does not meet school rules.

Source: ADM-D-014. Affects: BR-002. Date: 2026-11-18.

### BR-068 Employer registration

The employer registers one account with one email, then creates a company or asks to join one. The Company Auditor decides company and representative access.

Source: EMP-D-002. Affects: BR-021, ADM-D-014. Date: 2026-11-18.

### BR-069 Company evidence

The employer submits proof of registration when they add a company. An MOA is not part of the recruitment approval check.


Source: EMP-D-003. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-078 Membership switch

A membership switch waits while a live placement exists, and the admin ends the placement first.

Source: EMP-D-009. Affects: ADM-OQ-006. Date: 2026-11-18.

### BR-081 Rejected case returns

The submitter can replace a returned file in the same Review Request without an Admin action. Admin does not override the auditor’s decision.


Source: EMP-D-012. Affects: EMP-OQ-007. Date: 2026-11-18.

### BR-086 Case evidence

Revised. Company registration supports company review. Representative authority needs its own evidence. Do not add a program and term accreditation request.


Source: AUD-D-003. Affects: EMP-D-003. Date: 2026-11-18.

### BR-087 Decision with a reason

The auditor records a reason for approval, correction, or rejection. A correction or rejection names the item or criterion that failed (AUD-D-010).


Source: AUD-D-004. Affects: AUD-WF-001. Date: 2026-11-18.

### BR-088 Accreditation period

Retired for the first release. The LCC workflow does not use program and term accreditation.

Source: AUD-D-004. Affects: BR-070. Date: 2026-11-18.

### BR-089 Review Request claim

An authorized auditor can claim an unassigned Review Request at any time. No assignment or decision timer applies (AUD-D-009).


Source: AUD-D-005. Affects: AUD-EC-001. Date: 2026-11-18.

### BR-090 Term end closes the case

Retired for the first release. Closing the term does not close company recruitment reviews.


Source: AUD-D-006. Affects: AUD-EC-003. Date: 2026-11-18.

### BR-091 Three auditor notices

Use the [current auditor workflow](../05-auditor/03-workflows-and-status-flows.md) for assignment and reassignment. Do not send accreditation expiry notices.

Source: AUD-D-007. Affects: AUD-OQ-003. Date: 2026-11-18.

### BR-092 Conflict of interest

The auditor declares a link to the company, and the admin reassigns the case with a reason.

Source: AUD-D-008. Affects: AUD-EC-002. Date: 2026-11-18.

### BR-093 Student ID format

The student ID holds eight digits, stays unique, and serves as the sign-in name.

Source: ADM-D-026. Affects: BR-007. Date: 2026-11-18.

### BR-094 Report file terms

Use one signed PDF of at most 10 MB for a WAR submission. Check type, size, and access. Do not scan for malware or display the upload inline.

Source: STU-D-015. Affects: BR-061. Date: 2026-11-18.

### BR-095 Rejection reason

An adviser rejection needs a written reason, and the student reads it.

Source: ADV-D-016. Affects: BR-035. Date: 2026-11-18.

### BR-096 Evidence location

A company file sits on the company record, and the case points to the same file.

Source: ADM-D-027. Affects: XR-018. Date: 2026-11-18.

### BR-097 Read with no reason

A read needs no reason, and the audit row records the actor, the target, and the time.

Source: ADM-D-028. Affects: BR-029. Date: 2026-11-18.

### BR-098 Import refuses a live placement

The import refuses a row while the student holds a live placement.

Source: ADM-D-029. Affects: BR-017. Date: 2026-11-18.

### BR-099 Suspension cancels open work

A suspension cancels an open offer and an open application, and the student sees the reason.

Source: ADM-D-030. Affects: BR-023. Date: 2026-11-18.

### BR-100 Deactivation effects

A deactivation ends a live placement with a reason, withdraws open applications, and cancels an open offer. Employer representative deactivation follows [EMP-D-016](../04-employer/decision-log.md#emp-d-016-one-company-queue) instead.

Source: ADM-D-031. Affects: XR-019. Date: 2026-11-18. Status: Revised for Employer accounts on 2026-11-25.

### BR-101 Hours sum across placements

Revised. Sum the hours the adviser records from signed WARs across the student's placements in the term. A completed placement keeps its hours. Do not count a replacement WAR twice.

Source: ADM-D-032. Affects: XR-011. Date: 2026-11-18.

### BR-102 Notification record

The system keeps one row for each notice, with the recipient, the template, the status, and the sent time.

Source: ADM-D-033. Affects: XR-016. Date: 2026-11-18.

### BR-103 Student evaluation view

Retired for the first release. The school uses one signed PEF. The official grade stays outside Catalyst.

Source: ADM-D-034. Affects: XR-020. Date: 2026-11-18.

### BR-072 Company fields

The company record holds the name, the address, the contact name, the contact email, the industry, the website, the description, and the contact phone.

Source: EMP-D-005. Affects: EMP-OQ-001. Date: 2026-11-18.

### BR-073 Optional company fields

The contact phone, the website, and the description can stay empty.

Source: EMP-D-005. Affects: EMP-OQ-001. Date: 2026-11-18.

### BR-021 One active company

One employer account holds one active company membership at a time, and a switch needs a new approval.

Source: ADM-D-015. Affects: ADM-OQ-006, ADM-EC-007. Date: 2026-11-18.

### BR-023 Suspension stops new work

A suspended company cannot publish a posting, receive an application, or send an offer, and live placements continue.

Source: ADM-D-017. Affects: ADM-WF-002, ADM-EC-009. Date: 2026-11-18.

### BR-024 Block a duplicate company

The system blocks a new company account with the same name and address as an existing company.

Source: ADM-D-018. Affects: ADM-EC-008. Date: 2026-11-18.
