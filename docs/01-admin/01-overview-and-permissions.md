# Admin Overview and Permissions

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. Purpose

The Admin role exists to set up the school data and to clear the records that no other role can clear.

The admin owns the term calendar, the sections, the section courses, the accounts, the permission matrix, the overrides, the reports, and the audit trail.

The admin does not decide an accreditation, a MOA, or a company document. The auditor owns those decisions (ADM-D-002).

## 2. Success for this role

No record waits more than two school days for an admin decision (ADM-D-001).

The clock counts school days only. It pauses on weekends, holidays, and term breaks (ADM-D-024).

Each override carries a reason and a named admin.

The admin can replace or recover an admin account without a code change (ADM-D-003).

## 3. Who holds this role

An institution user with global scope.

The school holds two named admin accounts.

An admin account is personal. The school does not use a shared account.

## 4. What they can see

All records in the institution.

A read needs no reason. The audit row records the actor, the target, and the time (ADM-D-028).

## 5. What they can create

Terms, sections, section courses, and the student, adviser, and auditor accounts.

The admin creates a student account from one form or for many selected students in one action (ADM-D-025).

The import creates the student record and the enrollment, with no account (BR-064).

A student import row carries one email for notices (ADM-D-006).

An invited admin, adviser, or auditor account starts from one email link (ADM-D-012).

## 6. What they can edit

The term calendar, the section data, the section course adviser, and the account data.

The admin sets the year level on each section (ADM-D-007).

The admin sets a term to active or to closed (ADM-D-009).

Only one term is active at a time (ADM-D-013).

The admin moves one placement to a new adviser with a reason (ADM-D-010).

The admin does not edit a time entry, a weekly report, an evaluation score, or a verification decision.

## 7. What they can approve

The admin approves or rejects a company account.

A rejected company can correct the data and submit again (ADM-D-014).

The admin approves one active company membership for an employer (ADM-D-015).

The admin suspends an approved company with a reason. A suspension stops a new posting, a new application, and a new offer. Live placements continue (ADM-D-017).

The admin reinstates a suspended company.

The admin approves or rejects a company membership.

The admin reopens a rejected verification case.

The admin does not approve a MOA, a company document, or an accreditation (ADM-D-002).

## 8. What they can delete or archive

The admin does not delete a business record.

The admin moves a record to the read-only archive after the retention period.

The archive keeps the record and a reason. The admin does not restore a record from the archive.

## 9. What they must never do

Never decide an accreditation, a MOA, or a company document.

Never act on a record without an audit row.

Never hold more than two active admin accounts.

Never edit a record that the school keeps as evidence.

Never override a record without the normal guard (ADM-D-016).

## 10. Access checks and denial behaviour

The server checks the admin role for each page and each action.

The server checks the permission for each action.

The permission list holds fixed resource and action names (ADM-D-005).

The screen hides an action when the permission is absent.

A denied action writes an audit row.

The screen is not a security boundary.

## 11. Account lifecycle

An admin account starts from the setup command or from an invitation by an active admin.

The system keeps at most two active admin accounts (ADM-D-003).

The setup command resets a lost admin account when no active admin can sign in.

An invited account uses one email link. The link expires in 48 hours. The person sets a password and accepts the role (ADM-D-012).

## 12. Non-functional needs

The admin works on a desktop for bulk work and on a phone for a single decision.

A list page stays usable with 500 students and 100 companies.

The audit console answers one record query in under 2 seconds on the school network.

## 13. Related files

- [Decision log](./decision-log.md)
- [Open questions](./open-questions.md)
- [Session log](../../session-log.md)
- [Cross-role dependencies](../shared/cross-role-dependencies.md)
- [Business rules](../shared/business-rules.md)
