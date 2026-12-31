---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Catalyst project status

## Phase 8 release decision

**HOLD for real data. Use synthetic records only.** The school retains release authority, and no school sign-off exists. On 30 December 2026 Codex reviewed [candidate ca047ad0](https://github.com/chachaa10/catalyst-v2/commit/ca047ad0ccb82ed2dd2eb89abfcb60063519b884) for [#187](https://github.com/chachaa10/catalyst-v2/issues/187). The school must confirm the open owners and evidence below before cutover.

The [checklist](IMPLEMENTATION_CHECKLIST.md) records Phases 2, 3, 4, 6 and 7 as complete. Phase 5 remains open because 5.1 lacks evidence of recurring production dispatch. Packages 8.1–8.5 passed their targeted checks. Package 8.6 remains open. Recording this decision completes 8.7 only.

### Recent changes

- **Job matching (1 January 2027):** [Posting discovery](docs/plans/student-portal.md) uses rule-based scoring plus Postgres full-text and trigram search with a keyword fallback. See [business rules](docs/specification/BUSINESS_RULES.md#recruitment-matching).
- **Admin walkthrough (1 January 2027):** The seeded Admin workflow pass added announcement audiences, drafts, scheduling, attachments and archive, Admin Email configuration, contact number editing, sidebar links and setup fixes. Admin photo editing was excluded by product decision. See [Admin gaps](docs/plans/admin-portal-open-gaps.md).
- **Prisma ORM 8 (31 December 2026):** The Prisma 7 runtime, dependencies and legacy migration chain were removed. A lint rule blocks Prisma 7 regressions. Prisma 8-native migration rollback and recovery rehearsal tests remain deferred under package 8.6.

### Evidence on the candidate

- All 21 [readiness](apps/web/test/school-readiness.test.ts) and [policy](packages/core/src/modules/identity/domain/test/terms-policy.test.ts) unit tests passed.
- The 12 [isolation, file access and concurrency tests](docs/reviews/phase-8-cross-role.md) and the recovery test passed. Recovery took 8.452 seconds after the injected failure. One institution, three users, one file and 61 completed migrations reconciled. Owner access returned and another student remained blocked.
- The uncached Worker build and Wrangler dry run passed with a 19.45 MiB upload estimate against a 64 MiB limit and 394 static assets. No hosted deployment was attempted.
- The [cross-role browser run](docs/reviews/phase-8-cross-role.md) passed 16 scenarios with two workers and no retries. An earlier selector failure was fixed in test revision 7e6178d6. Application code stayed unchanged.
- The negative readiness check returned exit 1 and nine missing items while approvals were absent. The synthetic review withheld clearance when one approval was missing.

### Open owners and evidence

| Owner | Evidence still required |
| --- | --- |
| Deployment operator | Verify [scheduled publication](docs/plans/employer-portal-open-gaps.md) across recurring production runs and the [Auditor schedule](docs/plans/company-auditor-portal-open-gaps.md). Record timestamps and resulting transitions. |
| School administration, privacy and records officers | Supply current approved policy versions, handling responsibilities, retention and hosting decisions from the [nine-item review](docs/reviews/phase-8-school-readiness.md). Resolve live institution mapping before cutover. |
| School IT | Confirm [recovery ownership](docs/plans/admin-portal-open-gaps.md), encrypted daily backups, hosted rollback, restore timing and data loss. Supply candidate security, capacity, fault and monitoring results against [TEST-01 through TEST-04](docs/requirements/Catalyst-Non-Functional-Requirements-v2.md). |
| Program heads and OJT coordinator | Sign off [cohort settings, revised Week 1 dates and submission mode changes](docs/plans/ojt-adviser-portal-open-gaps.md). |
| Portal owners and accessibility reviewer | Complete [native zoom, keyboard, assistive technology, contrast and supported-device checks](docs/plans/student-portal-open-gaps.md) across critical journeys. |

A [later Neon drill](docs/reviews/phase-8-recovery.md#hosted-database-check-on-30-december-2026) recovered one synthetic row. A [follow-up drill](docs/reviews/phase-8-recovery.md#daily-snapshots-and-remote-r2-drill) restored a synthetic R2 file and set up daily Neon snapshots on the operator machine. The local snapshot timer was disabled before its first automatic run. Hosted recovery work stays deferred.

**Go rule.** Require every Phase 2–7 prerequisite, all Phase 8 packages and every applicable release gate to pass on the proposed revision. Require school approval and recorded manual outcomes. Missing, failed or stale evidence keeps the hold in force. Repeat verification after candidate changes. A dry run or a green test suite cannot authorize rollout.

## Implementation status

All five role portals have implementations, plans, work breakdowns and gap trackers. Use the [implementation checklist](IMPLEMENTATION_CHECKLIST.md) for verified package evidence, the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) for dependencies and each [portal plan](README.md#implementation-status) for behavior. Verify current behavior in source, migrations and tests. Do not treat this status page as test evidence for a new revision.
