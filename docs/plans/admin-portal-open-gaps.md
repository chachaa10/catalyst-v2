# Admin portal gaps

## Release hold · 30 December 2026

School IT should identify the recovery lead and alternate and verify encrypted backups, hosted rollback and restoration. School administration and the DPO must confirm policy versions and privacy responsibilities. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Manual walkthrough update · 1 January 2027

The [Admin manual walkthrough](../reviews/admin-manual-walkthrough-2026-12-31.md) exercised the seeded Admin workflow with `playwright-cli`. The follow-up fixes changed the portal in these areas:

- Dashboard setup checks now load for the global Admin.
- Verification assignments list open requests and reassignment succeeds.
- Admin announcements support school-wide, role, and filtered student audiences with drafts, scheduling, attachments, publishing, editing, Edited labels, and archiving.
- Admin profile contact number editing works. Photo editing was excluded by product decision; protected identity fields stay read-only.
- Settings now exposes Email configuration for the daily bulk email limit.
- Admin sidebar includes Announcements, Archive, and Settings links.
- Term assignments list, term course count, cohort setup and copy behavior, import template downloads, student validation wording, correction approval on seeded data, password policy feedback, and MFA recovery links were corrected.

The release hold for real data is unchanged. Remaining checks include manual TOTP and assisted recovery with a valid authenticator code, hosted school approvals, and the open gaps below.

## Earlier findings

[Portal plan](admin-portal.md) · [Work breakdown](admin-portal-wbs.md) · [Existing inventory](../../PROJECT_STATUS.md#admin)

The existing portal has 29 page routes. A route count does not establish that permissions or workflows are complete.

| Gap | Evidence or check | Resolution needed |
| --- | --- | --- |
| Real-data rollout | [School readiness review](../reviews/phase-8-school-readiness.md) found nine missing approvals. | Keep synthetic data only until the school verifies current evidence and records its decision. |
| Admin count | One active Admin is required. The [staff service](../../packages/core/src/modules/identity/application/staff-accounts.ts) checks for two active Admins before blocking invites. | Q1 A. Enforce one active Admin. Reconcile invitation, activation and database limits. |
| Staff roles | [Staff model](../../packages/core/src/modules/identity/domain/staff.ts) still uses Company Manager. | Q2 A. Enforce one role per account. Map the school reviewer to Company Auditor. Keep Company Representative registration separate. |
| Deactivation | [Staff actions](../../apps/web/src/routes/(admin)/admin/staff/+page.server.ts) guard the last active Auditor. [Auditor continuity integration](../../apps/web/test/integration/auditor-continuity.integration.test.ts) and [browser flows](../../apps/web/test/e2e/auditor-continuity.e2e.spec.ts) verify concurrent deactivations, session revocation and unfinished review release. | Q3 A. Require Adviser replacement first. Check pending work across every deactivation path. |
| Placement authority | [Placement actions](../../apps/web/src/routes/(admin)/admin/placements/[id]/+page.server.ts) expose endPlacement. | Exclude termination in release one. Q4 A + B and Q5 A require aggregate counts only. Remove individual placement list and detail access, including direct URLs and exports. |
| Adviser matching | Placement and requirement reads now require an active assignment matching program, term and section; revoked assignments and other-program access are denied. | [Placement scope audit](../../apps/web/test/integration/permission-scope-audit.integration.test.ts) and [Adviser ownership tests](../../apps/web/test/integration/adviser-ownership.integration.test.ts) verify the checks. |
| Technical controls | [System Health](../../apps/web/src/routes/(admin)/admin/system-health) shows Q60 readings and Q61 active incidents. The worker sends one in-app alert per episode. | [Local recovery and a hosted single-row restore passed](../reviews/phase-8-recovery.md). Recovery work is deferred and the local snapshot timer is disabled. [Remote R2 recovery passed](../reviews/phase-8-recovery.md#daily-snapshots-and-remote-r2-drill). Verify hosted rollback, encrypted backups, production backup timestamps and worker scheduling during the release rehearsal. The Prisma 8 migration removed the legacy Prisma 7 migration and recovery rehearsal tests; REL-01 invariant tests were restored in `apps/web/test/integration/rel01-db-invariants.integration.test.ts`; Prisma 8-native recovery rehearsal tests remain deferred to a future phase. |
| Remaining workflow coverage | Compare [Admin routes](../../apps/web/src/routes/(admin)/admin) with student corrections, privacy, announcements and semester setup. | The 1 January 2027 manual walkthrough updated announcements, settings, sidebar and setup checks. Remaining verification and release items stay in the walkthrough document. |
| Activation | Existing staff invitations use 48 hours. | Align student and staff invitations to three days. Use permanent password setup and required email OTP. Exclude temporary passwords from activation. |
| Academic setup | Check term scheduling, Mid Year labels and configuration copying against Q17–24. | Verify manual overrides preserve locks and that Admin cannot edit Adviser-owned settings through copy. |
| Import formats | [Student import](../../apps/web/src/routes/(admin)/admin/students/import/+page.server.ts) supports CSV and XLSX preview and commit. | Template download links now use the Admin template route. Verify atomic import including confirmed new sections. |
| Mail delivery | [SMTP transport](../../apps/web/src/lib/mail.server.ts) distinguishes transient errors. | Verify persistent queues, sender-wide quota handling, delayed issuance and failure visibility across restarts. |

## Cross-role verification backlog

Reconcile one-Admin provisioning, Account email, invitation timing and inherited program coverage. The [Archive integration tests](../../apps/web/test/integration/admin-archive.integration.test.ts) cover restoration and stale assignments. [Reporting tests](../../apps/web/test/integration/placements-reporting.integration.test.ts) exclude placements from Archive search and direct reads. [Dashboard checks](../../apps/web/test/e2e/admin-operations.e2e.spec.ts) cover aggregate totals without progress links. [Queue tests](../../apps/web/test/e2e/admin-governance.e2e.spec.ts) cover resolved alerts and anonymous access. Verify legacy placement, privacy intake and dedicated Reports actions are unreachable.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).

## Identity and delivery verification

Follow [the cutover inventory](legacy-identity-inventory.md) before production migration. Reconcile disputed ownership and stored links. Exercise direct requests to retired pages, exports and files after revocation. Verify authenticator enrollment, recovery codes, reauthentication and school-authorized recovery. Check dispatch priority across message types and reconciliation after a worker stops during a provider request.

## Historical graduation dates

After migration, open **Admin → Students → Graduates missing official dates**. Match the student and term to the official record. Enter and confirm the verified date. The list shows up to 100 enrollments and refreshes after each change. Leave unverifiable dates blank for follow-up. Term closure and OJT completion cannot establish a graduation date.

The [graduation service](../../packages/core/src/modules/students/application/graduation.ts) only fills missing dates on graduated enrollments and audits the change. The [graduate access test](../../apps/web/test/integration/graduate-access.integration.test.ts) covers verification, expiry and session revocation. The scheduled job processes up to 100 eligible accounts per run.
