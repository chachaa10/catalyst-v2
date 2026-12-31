# Catalyst project status

## Admin manual walkthrough update (1 January 2027)

The [Admin manual walkthrough](docs/reviews/admin-manual-walkthrough-2026-12-31.md) tested the seeded Admin workflow with `playwright-cli` and recorded fixes made afterwards. That pass added Admin contact number editing, Admin Email configuration, sidebar links for Announcements, Archive, and Settings, and the announcement workflow UI for school-wide, role, and filtered student audiences with drafts, scheduling, attachments, publishing, editing, Edited labels, and archiving. It also fixed the dashboard setup read, verification reassignment, cohort setup and copy behavior, term assignments and pagination, import template downloads, student validation wording, seeded correction approval, password policy feedback, and MFA recovery links. The release hold for real data remains in force. Admin photo editing was excluded by product decision. See the [Admin gaps tracker](docs/plans/admin-portal-open-gaps.md) for remaining checks.

## Prisma ORM 8 migration (31 December 2026)

Branch `prisma-8` completed the Prisma 7 -> 8 rewrite with `bun run check` green, unit 792/792, integration 462/462, integration-mocked 57/57, `test:e2e:review` 18/18, Worker size 16.67 MiB against 64 MiB, and `prisma db sign`/`db verify` passing. All Prisma 7 runtime code, dependencies and legacy migration chain were removed; a custom `catalyst-architecture/no-prisma-7` lint rule prevents regressions. Prisma 8-native migration rollback and recovery rehearsal tests remain deferred to a future phase (package 8.6). **Real-data rollout remains on hold** pending the school approvals below.

## Phase 8 release decision

**HOLD for real data. Use synthetic records only.** On 30 December 2026 Codex reviewed [candidate ca047ad0ccb82ed2dd2eb89abfcb60063519b884](https://github.com/chachaa10/catalyst-v2/commit/ca047ad0ccb82ed2dd2eb89abfcb60063519b884) for [#187](https://github.com/chachaa10/catalyst-v2/issues/187). The school retains release authority. No school sign-off was supplied.

### Why rollout stays on hold

The [checklist](IMPLEMENTATION_CHECKLIST.md) records Phases 2, 3, 4, 6 and 7 as complete. Phase 5 remains open because 5.1 lacks evidence of recurring production dispatch. Packages 8.1–8.5 passed their targeted checks. Package 8.6 remains open. Recording this decision completes 8.7 only.

**Negative check.** The earlier [recovery report](docs/reviews/phase-8-recovery.md) names 0f1d78db. Comparing it with the candidate showed a revision mismatch. Repeating the local rehearsal did not clear the open prerequisites. Running `bun scripts/school-readiness.ts` without supplied approvals returned exit 1 and nine missing items. The [synthetic review](apps/web/test/school-readiness.test.ts) also withheld clearance when one approval was missing.

### Automated evidence on the candidate

- All 21 [readiness](apps/web/test/school-readiness.test.ts) and [policy](packages/core/src/modules/identity/domain/test/terms-policy.test.ts) unit tests passed.
- The 12 [isolation, file access and concurrency tests](docs/reviews/phase-8-cross-role.md) and the recovery test passed. Recovery took 8.452 seconds after the injected failure. One institution, three users, one file and 61 completed migrations reconciled. The SHA-256 matched the earlier report. The owner regained access and another student remained blocked.
- The uncached Worker build and Wrangler dry run passed with a 19.45 MiB upload estimate against a 64 MiB limit and 394 static assets. No hosted deployment was attempted.
- The initial [cross-role run](docs/reviews/phase-8-cross-role.md) passed 15 of 16 checks. The external host confirmation stayed disabled. [Test revision 7e6178d6](https://github.com/chachaa10/catalyst-v2/commit/7e6178d6) waited for the form to settle and checked the Auditor selection. All 16 scenarios then passed with two workers and no retries. Application code stayed unchanged. The cause of the first failure remains unconfirmed.

### Manual evidence and owners

The initial review lacked manual approval, physical-device inspection and hosted recovery. A [later Neon drill](docs/reviews/phase-8-recovery.md#hosted-database-check-on-30-december-2026) recovered one synthetic row. A [follow-up drill](docs/reviews/phase-8-recovery.md#daily-snapshots-and-remote-r2-drill) restored a synthetic R2 file and set up daily Neon snapshots on the operator machine. Recovery work is deferred. The local snapshot timer was disabled before its first automatic run. The following owners are proposed roles. The school must confirm appointments.

| Owner | Evidence still required |
| --- | --- |
| Deployment operator | Verify [scheduled publication](docs/plans/employer-portal-open-gaps.md) across recurring production runs and the [Auditor schedule](docs/plans/company-auditor-portal-open-gaps.md). Record timestamps and resulting transitions. |
| School administration, privacy and records officers | Supply current approved policy versions, handling responsibilities, retention and hosting decisions from the [nine-item review](docs/reviews/phase-8-school-readiness.md). Resolve live institution mapping before cutover. |
| School IT | Confirm [recovery ownership](docs/plans/admin-portal-open-gaps.md), encrypted daily backups, hosted rollback, restore timing and data loss. Supply candidate security, capacity, fault and monitoring results against [TEST-01 through TEST-04](docs/requirements/Catalyst-Non-Functional-Requirements-v2.md). |
| Program heads and OJT coordinator | Sign off [cohort settings, revised Week 1 dates and submission mode changes](docs/plans/ojt-adviser-portal-open-gaps.md). |
| Portal owners and accessibility reviewer | Complete [native zoom, keyboard, assistive technology, contrast and supported-device checks](docs/plans/student-portal-open-gaps.md) across critical journeys. |

**Go rule.** Require every Phase 2–7 prerequisite, all Phase 8 packages and every applicable release gate to pass on the proposed revision. Require school approval and recorded manual outcomes. Missing, failed or stale evidence keeps the hold in force. Repeat verification after candidate changes. A dry run or a green test suite cannot authorize rollout.

## Historical inventory

**Snapshot:** 22 December 2026 UTC, `main` at `db587bc8` plus local planning edits.

All five roles have plans, work breakdowns and gap trackers. Student and Admin have the broadest portal coverage. Company Representative, Company Auditor and OJT Adviser each have a summary page backed by existing services. All five planning interviews are complete. Implementation counts come from the original snapshot.

The December 22 inventory inspected source, plans and test inventory. It did not run the app, browser flows, type checks or test suites. Earlier test results in role documents apply to their recorded revisions. No role is certified ready for production.

## Role coverage

| Role | Pages | Action files | Implementation observed |
| --- | ---: | ---: | --- |
| Student | 40 | 25 | Broad portal coverage. Recruitment and academic handoffs need alignment. |
| Company Representative | 1 | 0 | Membership summary and separate legacy registration. Recruitment workspace pending. |
| Company Auditor | 1 | 0 | Open review summary. Core review operations exist. |
| OJT Adviser | 1 | 0 | Weekly report and narrative queues. Academic services exist. |
| Admin | 33 | 22 | Broad administration workflows. Authority needs reconciliation. |

Counts cover each role group in [SvelteKit routes](apps/web/src/routes). Pages count `+page.svelte` files. Action files count `+page.server.ts` files that export `actions`. Shared auth routes are excluded.

## Role findings

### Student

[Plan](docs/plans/student-portal.md) · [WBS](docs/plans/student-portal-wbs.md) · [Gaps](docs/plans/student-portal-open-gaps.md) · [Routes](apps/web/src/routes/(student)/student)

- **Present:** Dashboard, onboarding, profile, postings, saved opportunities, applications, offers, external registration, placement, documents, time records, weekly reports, journal, messaging, announcements, schedule and history.
- **Recruitment:** The [posting card](apps/web/src/lib/features/student/recruitment/discovery/posting-card.svelte) still uses allowance amounts. Align discovery, application and acceptance with branch selection, allowance labels, fixed targets, seven-day intake grace and acceptance above target. Verify generic competing outcomes and external placement privacy.
- **Academic and account gaps:** Missing workflows for holds, extensions, waived or superseded requirements and announcement publishing. Also PDF generation, notification preferences, email verification and two-factor authentication.
- **Release mismatch:** A [concern detail page](apps/web/src/routes/(student)/student/concerns/[case]/+page.svelte) exists despite deferred formal complaints. Check navigation and direct access before release. Keep ordinary adviser support.

### Company Representative

[Plan](docs/plans/employer-portal.md) · [WBS](docs/plans/employer-portal-wbs.md) · [Gaps](docs/plans/employer-portal-open-gaps.md)

- **Present:** The [home loader](apps/web/src/routes/(employer)/employer/+page.server.ts) lists memberships. [Registration](apps/web/src/routes/(auth)/sign-up/employer) lives under authentication. The [server bridge](apps/web/src/lib/server/ojt/employer.server.ts) supports company information, membership requests, evidence uploads and placement reads.
- **Missing:** Company claims and replacement, verification tracking, posting management, applicants, interviews, offers, intern management, contextual messages, calendar and settings.
- **Priority checks:** Exercise approval and successor access across both company portals. Remove hard capacity assumptions from the shared offer flow. A company match or replacement must never expose external placements.

### Company Auditor

[Plan](docs/plans/company-auditor-portal.md) · [WBS](docs/plans/company-auditor-portal-wbs.md) · [Gaps](docs/plans/company-auditor-portal-open-gaps.md)

- **Present:** The [home loader](apps/web/src/routes/(company-manager)/company-manager/+page.server.ts) summarizes open requests. The [server bridge](apps/web/src/lib/server/ojt/company-manager.server.ts) and [verification module](packages/core/src/modules/verification) expose queue, claim, assignment, evidence and decision operations.
- **Missing:** Review workspace, durable assignment and automatic release, combined registration decisions, company directory, evidence configuration, renewals, takedowns, suspension, reinstatement, analytics, messages and activity history.
- **Permissions:** Role defaults are system-managed. Auditor permissions are preview-only for evidence and read-only for MOA status: no document download or MOA decision grants. Shared MOA directory reads are denied, and [file access tests](apps/web/test/integration/file-access.integration.test.ts) and [MOA status tests](apps/web/test/integration/deployment-work-records.integration.test.ts) enforce the boundary.

### OJT Adviser

[Plan](docs/plans/ojt-adviser-portal.md) · [WBS](docs/plans/ojt-adviser-portal-wbs.md) · [Gaps](docs/plans/ojt-adviser-portal-open-gaps.md) · [Shared handoffs](docs/plans/cross-portal-workflows.md)

- **Present:** The home page summarizes weekly accomplishment reports and narratives. The bridge covers placement reads, deployment clearance, recording hours, returning reports, narrative decisions, program targets, templates and announcement publishing.
- **Planning complete through Q116.** Implementation and runtime verification remain pending.
- **Priority checks:** Verify assigned review access, coverage at start and formal holds. Preserve ongoing placements through normal MOA expiry.

### Admin

[Plan](docs/plans/admin-portal.md) · [WBS](docs/plans/admin-portal-wbs.md) · [Gaps](docs/plans/admin-portal-open-gaps.md) · [Routes](apps/web/src/routes/(admin)/admin)

- **Present:** Student records and import, staff invitations and access, terms, courses, sections, companies, announcements, account corrections, verification reassignment, audit history, archive, System Health and account settings. Role permissions are system-managed with no permission management screen. Admin membership decisions, privacy request routes, dedicated Admin reports and individual placement actions are absent. Seven browser specs have an `admin` filename prefix.
- **Authority checks:** [Staff deactivation](apps/web/src/routes/(admin)/admin/staff/+page.server.ts) protects the last active Auditor and releases unfinished assignments. Admin representative deactivation and reactivation are denied; [vacancy tests](apps/web/test/integration/representative-vacancy.integration.test.ts) exercise the Auditor-owned transfer path. [Verification reassignment](apps/web/src/routes/(admin)/admin/verification/+page.server.ts) shows only company name, assigned Auditor and review status.

## Cross-portal priorities

| Area | Roles | Acceptance check |
| --- | --- | --- |
| Role migration | All | Preserve accounts, access, history and supported inbound links through the [role map](docs/specification/DOMAIN_MODEL.md#role-migration). |
| Company onboarding | Representative, Auditor, Student | One decision for a new representative-led registration. A student can register an external host without a representative account. |
| Recruitment | Representative, Student, Auditor | Apply the same intake, branch, offer and restriction rules at discovery, submission and acceptance. |
| Placement and MOA | All | Separate confirmation from deployment. Keep external records outside representative access. Enforce Adviser ownership of agreements. |
| Continuity | Admin, Auditor, Representative | Test concurrent staff deactivation, review release, representative vacancy, replacement and revoked access. |
| Placement continuity | All | No company suspension or placement exits. Preserve coverage valid at start and distinguish formal holds from ordinary absences. |
| Communication and accountability | All | Recheck access to messages, previews, exports and audit history after role, record or assignment changes. |

## Documentation reconciliation

All five interviews and [Audit D1–D22](docs/specification/DECISION_REGISTER.md) are reflected in the [unified specification](docs/specification/SYSTEM_OVERVIEW.md). Use the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) for dependencies, evidence and release checks. Students can propose MOA terms, inspect holds, submit overtime letters and print their Apprentice Ledger from [placement records](apps/web/src/routes/(student)/student/records). The [isolation tests](apps/web/test/integration/phase-6-isolation.integration.test.ts) cover company replacement, assignment revocation and closed placements. The inventory above keeps its original revision and implies no implementation progress.

- Replace section-level grants with one program owner per term. Preserve ongoing placement responsibility.
- Align dashboard, Archive, enrollment checks and domain migration before certifying access.
- The [Terms](docs/requirements/archive/Catalyst-Terms-and-Conditions.md) and [Privacy Notice](docs/requirements/archive/Catalyst-Data-Privacy-Notice.md) are stale. Production approval is outstanding.

## Reference documents

Use the [glossary](GLOSSARY.md), [superseded requirements](docs/plans/superseded-requirements.md), [verification policy](docs/plans/company-verification-policy.md), [recruitment lifecycle](docs/plans/recruitment-lifecycle.md), [permissions](docs/plans/permissions-and-visibility.md) and [notification matrix](docs/plans/notification-matrix.md) for intended behavior. The [historical requirements](docs/requirements) provide background. Recheck source and runtime evidence when updating this snapshot.

## Phase 6 implementation update

Phase 6 deployment and work records are implemented on the current branch. The [deployment and work-records integration suite](apps/web/test/integration/deployment-work-records.integration.test.ts) verifies linked notarized MOA coverage, the five initial requirements under four submission modes, Sunday–Saturday attendance and rest rules, signed WAR versions, Week 1 deployment, batch review, formal holds, one-time credit release, overtime authorization and ceilings, summary reconciliation, external isolation and rollover continuity. The Adviser [placements workspace](apps/web/src/routes/(adviser)/adviser/placements), [weekly report queue](apps/web/src/routes/(adviser)/adviser/war) and [school forms](apps/web/src/routes/(adviser)/adviser/templates) expose these actions. The internal representative [hosted students](apps/web/src/routes/(company-representative)/company-representative/placements) page exposes authorized summaries. The inventory above keeps its original revision for unrelated areas.

## BSIS planning update

Phase 6 records now cover the BSIS deployment, credit, rest, overtime and summary checks listed in the [implementation checklist](IMPLEMENTATION_CHECKLIST.md). No BSIS workflow outside those checks is certified by this update. See the [five-role baseline](docs/plans/bsis-ojt-cross-role-draft.md) and [decision record](docs/plans/bsis-ojt-gap-review.md).

Admin maintains programs, terms, sections, assignments and defaults, and preserves locked cohort targets. Plan IS 181 for fourth year, first semester, six units, 486 required hours, 500 maximum credit, 430 PEF threshold, eight regular hours and Sunday–Saturday weeks with weekly rest. Admin sets required hours. The assigned Adviser configures PEF thresholds and maximum credit, evidence modes, academic reviews, overtime and completion. Exclude Admin termination and internship evidence access.
