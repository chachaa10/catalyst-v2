# Company Auditor implementation gaps

Static source review only. The [plan](company-auditor-portal.md) describes intended behavior. The [work breakdown](company-auditor-portal-wbs.md) tracks proposed delivery.

| Area | Current evidence | Remaining work |
| --- | --- | --- |
| Role | [Staff roles](../../packages/core/src/modules/identity/domain/staff.ts) and the [home loader](../../apps/web/src/routes/(company-manager)/company-manager/+page.server.ts) use company_manager. | Coordinate the role and route migration without creating a sixth role. |
| Review | The home loader summarizes open requests. [Core operations](../../packages/core/src/modules/verification/application/recruitment-reviews.ts) support claim, assignment, conflict and decision. | Provide authorized detail and action flows. Test conflicting claims, loss of access and continuity when no reviewer is available. |
| Findings | [Review policy](../../packages/core/src/modules/verification/domain/recruitment-review.ts) distinguishes company registration and representative authority. | Reconcile both checks in one registration outcome. Verify reuse, resubmission, student proposals and replacement. |
| Permissions | [Permission defaults](../../packages/core/src/modules/identity/domain/permissions.ts) include document, agreement, case and report capabilities. | Trace and remove Auditor MOA decision rights in the future implementation. Verify adviser ownership and authorized status reporting. Permission names alone do not establish working pages. |
| Other workflows | The role home does not demonstrate restrictions, company history, exports or reminders. | Trace each workflow through its owning module and test both portals before marking it complete. |

## Round 2 checks

The home summary cannot supply the full Q11 preview or the six Q10 views. The [review kinds](../../packages/core/src/modules/verification/domain/recruitment-review.ts) cover two checks. Map the six request sources to the applicable checks. Check pre-claim access in the underlying reads as well as the page.

The [case queue](../../packages/core/src/modules/verification/persistence/prisma-verification-repository.ts) falls back to the last reviewer when no assigned manager exists. The [recruitment review repository](../../packages/core/src/modules/verification/persistence/prisma-recruitment-review-repository.ts) records claim and assignment audit entries and returns an owner override. Verify that a fresh read agrees across views. A previous reviewer must not regain access through a fallback after release.

Core verification lacks a dedicated inactivity timer, automatic release and private review notes in the reviewed paths. Company creation time cannot measure request waiting time or reviewer inactivity. Keep applicant feedback separate from internal notes.

## Round 3 checks

Verify that neither review kind can grant partial approval on a new registration. Test existing company verification reuse separately. Check revocation of existing sessions and file access on replacement. Test paused timers, a fresh window on resubmission and single-Auditor approval against the [decision log](company-auditor-portal.md#round-3-decisions).

## Round 4 checks

Trace directory and export access separately from assigned verification access. Check that company creation and protected corrections originate with authorized submitters. Verify manual duplicate resolution and archive guards across both placement sources. Confirm the correction path for unrepresented hosts, returned renewals after day 30 and compliance follow-up before closing these gaps.

Keep school policy questions on renewal exceptions, sensitive cases, retention and official contacts separate from software delivery.
