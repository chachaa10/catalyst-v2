# Company Auditor implementation gaps

## Release hold · 30 December 2026

The verification service operator should confirm the deployed reminder and release schedule. The school DPO must approve evidence retention and hosting before reviewers use real documents. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Earlier findings

Static source review only. The [plan](company-auditor-portal.md) describes intended behavior. The [work breakdown](company-auditor-portal-wbs.md) tracks proposed delivery.

| Area | Current evidence | Remaining work |
| --- | --- | --- |
| Role | [Staff roles](../../packages/core/src/modules/identity/domain/staff.ts) and the [home loader](../../apps/web/src/routes/(company-manager)/company-manager/+page.server.ts) use company_manager. | Coordinate the role and route migration without creating a sixth role. |
| Review | The home loader summarizes open requests. [Core operations](../../packages/core/src/modules/verification/application/recruitment-reviews.ts) support claim, assignment, conflict and decision. | Provide authorized detail and action flows. Test conflicting claims, loss of access and continuity when no reviewer is available. |
| Findings | [Registration review](../../packages/core/src/modules/verification/application/registration.ts) decides legitimacy and authority together. The [portal test](../../apps/web/test/e2e/registration.e2e.spec.ts) covers a return, resubmission, approval, protected previews and denied bulk decisions. | Check verification reuse for proposals, claims, replacements and renewals separately. |
| Permissions | [Permission defaults](../../packages/core/src/modules/identity/domain/permissions.ts) keep Auditor evidence preview-only and MOA status read-only. | System-managed permissions are verified: no document download or MOA decision grants; [file access tests](../../apps/web/test/integration/file-access.integration.test.ts) and [MOA status tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) enforce the boundaries. |

| Other workflows | The role home does not demonstrate restrictions, company history, exports or reminders. | Trace each workflow through its owning module and test both portals before marking it complete. |

## Round 2 checks

The home summary cannot supply the full Q11 preview or the six Q10 views. The [review kinds](../../packages/core/src/modules/verification/domain/recruitment-review.ts) cover two checks. Map the six request sources to the applicable checks. Check pre-claim access in the underlying reads as well as the page.

The [case queue](../../packages/core/src/modules/verification/persistence/prisma-verification-repository.ts) falls back to the last reviewer when no assigned manager exists. The [recruitment review repository](../../packages/core/src/modules/verification/persistence/prisma-recruitment-review-repository.ts) records claim and assignment audit entries and returns an owner override. Verify that a fresh read agrees across views. A previous reviewer must not regain access through a fallback after release.

[The shared queue](../../apps/web/src/routes/%28auditor%29/auditor/queue/+page.server.ts) uses request submission time for waiting and assignment activity for release. The [hourly workflow](../../.github/workflows/verification-queue.yml) needs the migrated database and the `DATABASE_URL` repository secret. It writes in-app reminders and releases with the audit event. Run `bun packages/core/scripts/sweep-verification.ts` with the same environment for catch-up. Verify the deployed schedule after merge.

[Queue integration tests](../../apps/web/test/integration/verification-queue.integration.test.ts) exercise the six sources with synthetic submissions. [Browser tests](../../apps/web/test/e2e/verification-queue.e2e.spec.ts) cover desktop and mobile claims. The legacy company registration upload supplies only the company name and industry. Future producers must supply safe location, organization, requirement and duplicate facts through `submitVerification`. Keep applicant feedback separate from internal notes. The [registration workflow](../../apps/web/test/integration/verification-registration-workflow.integration.test.ts) and [evidence workflow](../../apps/web/test/integration/evidence.integration.test.ts) cover the combined reviewer, evidence versions and corrections under 4.2.

## Round 3 checks

The [registration tests](../../apps/web/test/integration/verification-queue.integration.test.ts) exercise combined approval, repeated corrections, rejection restrictions and owner checks. The school must clear the registration block before a serious rejection can proceed. There is no clearance screen yet. Test existing company verification reuse separately. Check revocation of existing sessions and file access on replacement. Test paused timers, a fresh window on resubmission and single-Auditor approval against the [decision log](company-auditor-portal.md#round-3-decisions).

## Round 4 checks

Trace directory and export access separately from assigned verification access. Check that company creation and protected corrections originate with authorized submitters. Verify manual duplicate resolution and archive guards across both placement sources. Verify separate compliance requests for existing companies.

## Round 5 checks

Trace student correction proposals, the one-time renewal window, posting correction review through the owning services. Check cancellation notices, restricted sessions and adviser tasks across both portals. Apply Round 6 rules to offer deadlines and timely corrections.

## Round 6 checks

Use Q83 for student proposals and Q84–87 for dashboard coverage. Verify the six card queries, report filters, CSV scope, digest scheduling, message access, audit links and checklist versions. Test expiry with invalid verification and compare eligibility across portals.

## Round 7 checks

- The [evidence reader](../../packages/core/src/modules/verification/application/auditor-review-reads.ts) and file delivery use preview-only Auditor access. Role defaults omit document download and MOA decisions. [File access integration](../../apps/web/test/integration/file-access.integration.test.ts) tests direct access and revoked links so a removed button cannot bypass Q92.
- Verify the last-active-Auditor guard across every deactivation path and concurrent requests. Check for stale assignments and resubmissions after loss of access.
- Test representative vacancy separately from external host verification. Check that global search and exports cannot disclose external placements, business files or reviewer performance.
- Reconcile chart definitions before implementation, especially the processing-time clock, comparison baselines and the measure for most active companies. Test filtered reports against dashboard totals and verify full mobile workflows.

Keep school policy questions on renewal exceptions, sensitive cases, retention and official contacts separate from software delivery.

## BSIS review boundary

Trace company views, reports, downloads and queue creation against the [isolation checks](company-auditor-portal-wbs.md#bsis-isolation-checks). Maintain authorized agreement status visibility only.

## Cross-role verification backlog

Verify company_manager maps to the school Auditor. Test the last active Auditor guard, the three-day invitation window and queue access after activation. Confirm Admin reassignment cannot expose evidence or approve changes.

## Company eligibility verification

Phase 4 evidence is linked in [checklist item 4](../../IMPLEMENTATION_CHECKLIST.md). Three checks remain:

- [Permission defaults](../../packages/core/src/modules/identity/domain/permissions.ts) are reconciled with Adviser-owned MOA decisions and preview-only evidence access. The [file access integration](../../apps/web/test/integration/file-access.integration.test.ts) denies original business evidence downloads to Auditors, and the [legacy evidence reader](../../packages/core/src/modules/verification/application/auditor-review-reads.ts) and defaults no longer grant document download or MOA decisions.
- Consolidate the separate Auditor and student evidence preview endpoints before adding new preview consumers.
- Keep school policy decisions on serious-rejection clearance, evidence alternatives and renewal exceptions separate from software delivery.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
