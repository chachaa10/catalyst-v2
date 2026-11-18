# Business Rules, Part A

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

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

An admin override needs the same guard as the normal path, and a completion override needs both evaluations and the approved minutes.

Source: ADM-D-016. Affects: XR-013, ADM-OQ-007. Date: 2026-11-18.

### BR-025 Six overrides

The admin holds six overrides: completion, evaluation reopen, placement end, verification reopen, company suspension, and account deactivation.

Source: ADM-D-019. Affects: ADM-OQ-007, BR-022. Date: 2026-11-18.

### BR-032 Adviser owns the weekly decisions

The adviser owns student progress and the weekly report decisions for the assigned section courses.

Source: ADV-D-001. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-033 Only the current adviser of record

Only the current adviser of record reads and approves a placement.

Source: ADV-D-002. Affects: ADM-D-010. Date: 2026-11-18.

### BR-039 Adviser read scope

The adviser reads the time entries, the weekly reports, and the evaluation, and does not read the company documents.

Source: ADV-D-008. Affects: ADV-OQ-005, ADM-D-002. Date: 2026-11-18.

### BR-080 Employer password

The employer sets the password at registration, and the admin approves the account before the first use.

Source: EMP-D-011. Affects: EMP-OQ-006. Date: 2026-11-18.

### BR-084 Auditor verifies

The auditor verifies a company and its evidence for one program and one term.

Source: AUD-D-001. Affects: AUD-WF-001. Date: 2026-11-18.

### BR-085 Case assignment

The admin assigns each case to one auditor, and the auditor sees the assigned cases only.

Source: AUD-D-002. Affects: ADM-D-019. Date: 2026-11-18.

## 2. Company and agreement rules

### BR-001 Auditor decides the evidence

The company auditor decides the MOA and each company document inside the accreditation case.

Source: ADM-D-002. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-002 Admin decides the company account

The admin approves, rejects, suspends, or reinstates the company account, and does not decide a MOA or a document.

Source: ADM-D-002. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-020 Company resubmission

A rejected company can correct the data and submit again, and each submission writes an audit row.

Source: ADM-D-014. Affects: BR-002. Date: 2026-11-18.

### BR-068 Employer registration

The employer registers one account with one email, then creates a company or asks to join one. The admin approves the account and the membership.

Source: EMP-D-002. Affects: BR-021, ADM-D-014. Date: 2026-11-18.

### BR-069 Company evidence

The employer uploads the licence, the registration, and the signed MOA, and the auditor decides each item inside the case.

Source: EMP-D-003. Affects: XR-001, XR-002. Date: 2026-11-18.

### BR-078 Membership switch

A membership switch waits while a live placement exists, and the admin ends the placement first.

Source: EMP-D-009. Affects: ADM-OQ-006. Date: 2026-11-18.

### BR-081 Rejected case returns

The admin reopens a rejected case, the employer edits the evidence, and the case returns to submitted.

Source: EMP-D-012. Affects: EMP-OQ-007. Date: 2026-11-18.

### BR-086 Case evidence

The case holds the business licence, the registration, the signed MOA, and the program and term data.

Source: AUD-D-003. Affects: EMP-D-003. Date: 2026-11-18.

### BR-087 Decision with a reason

The auditor approves or rejects with a reason, and a rejection names the failed item.

Source: AUD-D-004. Affects: AUD-WF-001. Date: 2026-11-18.

### BR-088 Accreditation period

The accreditation starts at approval and ends at the term end.

Source: AUD-D-004. Affects: BR-070. Date: 2026-11-18.

### BR-089 Assignment deadline

The admin assigns a case within two school days, and after that any auditor can claim it.

Source: AUD-D-005. Affects: AUD-EC-001. Date: 2026-11-18.

### BR-090 Term end closes the case

A case that passes the term end closes unapproved, and the employer opens a new case for the next term.

Source: AUD-D-006. Affects: AUD-EC-003. Date: 2026-11-18.

### BR-091 Three auditor notices

The auditor receives three notices by email: a new assigned case, a reassigned case, and an expiry warning at 30 days.

Source: AUD-D-007. Affects: AUD-OQ-003. Date: 2026-11-18.

### BR-092 Conflict of interest

The auditor declares a link to the company, and the admin reassigns the case with a reason.

Source: AUD-D-008. Affects: AUD-EC-002. Date: 2026-11-18.

### BR-093 Student ID format

The student ID holds eight digits, stays unique, and serves as the sign-in name.

Source: ADM-D-026. Affects: BR-007. Date: 2026-11-18.

### BR-094 Report file terms

The weekly report is one PDF of at most 10 MB, and the system scans it.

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

A deactivation ends a live placement with a reason, withdraws open applications, and cancels an open offer.

Source: ADM-D-031. Affects: XR-019. Date: 2026-11-18.

### BR-101 Hours sum across placements

The course total sums the approved minutes of every placement in the term.

Source: ADM-D-032. Affects: XR-011. Date: 2026-11-18.

### BR-102 Notification record

The system keeps one row for each notice, with the recipient, the template, the status, and the sent time.

Source: ADM-D-033. Affects: XR-016. Date: 2026-11-18.

### BR-103 Student evaluation view

The student sees both evaluations after both submit, with the comments.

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
