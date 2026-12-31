---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Admin portal gaps

## Release hold · 30 December 2026

School IT should identify the recovery lead and alternate and verify encrypted backups, hosted rollback and restoration. School administration and the DPO must confirm policy versions and privacy responsibilities. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Manual walkthrough update · 1 January 2027

A seeded workflow walkthrough with `playwright-cli` verified these fixes:

- Dashboard setup checks load for the global Admin.
- Verification assignments list open requests and reassignment works.
- Announcements support school-wide, role and filtered student audiences with drafts, scheduling, attachments, publishing, editing, Edited labels and archiving.
- Admin contact number editing works. Photo editing was excluded by product decision. Protected identity fields stay read-only.
- Settings exposes Email configuration for the daily bulk email limit.
- Admin sidebar includes Announcements, Archive and Settings.
- Term assignments, cohort setup and copy, pagination, import template downloads, student validation wording, seeded correction approval, password policy feedback and MFA recovery links were corrected.

The release hold for real data is unchanged. Remaining checks include manual TOTP and assisted recovery with a valid authenticator code, hosted school approvals and recovery verification. Recovery and migration evidence: [recovery drills](../reviews/phase-8-recovery.md), [REL-01 DB invariants](../../apps/web/test/integration/rel01-db-invariants.integration.test.ts). Prisma 8-native recovery rehearsal tests remain deferred.

## Historical graduation dates

After migration, open **Admin → Students → Graduates missing official dates**. Match the student and term to the official record. Enter and confirm the verified date. The list shows up to 100 enrollments and refreshes after each change. Leave unverifiable dates blank for follow-up. Term closure and OJT completion cannot establish a graduation date.

The [graduation service](../../packages/core/src/modules/students/application/graduation.ts) only fills missing dates on graduated enrollments and audits the change. The [graduate access test](../../apps/web/test/integration/graduate-access.integration.test.ts) covers verification, expiry and session revocation. The scheduled job processes up to 100 eligible accounts per run.

## Verification references

Follow [the cutover inventory](legacy-identity-inventory.md) before production migration. See the [implementation checklist](../../IMPLEMENTATION_CHECKLIST.md) for completed evidence and the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md) for intended behavior.
