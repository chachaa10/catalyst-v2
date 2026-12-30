# Student portal open gaps

## Release hold · 30 December 2026

The Student portal owner should verify keyboard navigation, visible focus, screen reader feedback and native 200% zoom through record and file access. The school DPO must confirm the current privacy notice and handling responsibilities. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Earlier findings

See the [final decisions](cross-portal-workflows.md#final-decision-round) and [school policy items](cross-portal-workflows.md#school-policy-follow-up). Documentation does not establish implementation.

## Open gaps

| Area | Gap | Next step |
| --- | --- | --- |
| Requirement status producers | `DocumentSubmissionStatus` allows `superseded` and `waived`, and display and action guards handle both. No use case or route can set either status. Verification used temporary SQL fixtures. | Add an Adviser or Admin requirement workflow that produces both statuses, or document them as unsupported states. |
| Announcement publisher UI | Core announcement use cases and the Adviser bridge accept `requiresAcknowledgment`. No route publishes or updates announcements, so the flag cannot be set from the app. | Add an Adviser or Admin announcement route with the acknowledgment toggle and browser verification. |
| Printer output | Binary PDF generation is not implemented. Weekly reports use browser print, HTML and CSV or upload flows. | Keep browser print or add a PDF dependency in a separate slice. |
| Hold and extension workflows | Schema has no hold or extension workflow for placements or weekly reports. | Document as unsupported or add schema and staff workflow later. |
| Notification preferences | No per-student notification preference storage exists. The UI states the limit. | Document as unsupported until schema and delivery rules exist. |
| 2FA and email verification | Release gaps are stated in the account security UI. | Add identity provider support in a later security slice. |

## Residual checks

- **Recruitment:** [Branch intake tests](../../apps/web/test/integration/posting-takedown.integration.test.ts) verify search, bookmarks, direct links and final submission at the Manila cutoff before the worker runs. Verify draft recovery across closure separately. Remove monetary sorts and posting schedule filters.
- **Offers:** [Offer tests](../../apps/web/test/integration/offer-lifecycle.integration.test.ts) verify independent expiry and acceptance above target. Both race orders and retries leave one placement pending requirements. [Browser tests](../../apps/web/test/e2e/offer-lifecycle.e2e.spec.ts) cover assigned Adviser approval and both student responses. Preserve previous attempts, optional attendance replies, changed-branch consent and generic competing closures. Never disclose the selected company.
- **External placements:** Keep access restricted after a company claim. Test denial of all representative access, student document submission, confidential evaluation channels and separate deployment clearance. Phase 4 [external host e2e](../../apps/web/test/e2e/external-host.e2e.spec.ts), [queue integration](../../apps/web/test/integration/verification-queue.integration.test.ts) and [file access integration](../../apps/web/test/integration/file-access.integration.test.ts) cover business-only host proposals and denial of representative access to external placements after a claim. Later phases still cover student document submission, confidential evaluation channels and separate deployment clearance.
- **Synthetic fixtures:** The Placement office fixtures are documented in [the fixtures guide](../../scripts/dev-fixtures/README.md).

## BSIS verification backlog

The [deployment and work-records integration suite](../../apps/web/test/integration/deployment-work-records.integration.test.ts) verifies the five initial requirement modes, MOA coverage, credit withholding, Sunday–Saturday attendance, rest rules, signed WAR versions, overtime authorization and credit ceilings. Check remaining supervisor profile, premature completion, late PEF access and duplicate evidence items separately.

## Round 9 scope

Omit announcement acknowledgment and publisher tracking from the release. Verify personal unread state, Edited labels and automatic PEF availability notices.

## Phase 7 verification

The [WAR correction tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) verify both placement paths at 435 → 425 → 435 and 490 → 480 → 490 hours. Student and Adviser totals agree. A shortfall blocks clearance while preserving signed evidence and receipts. The [Adviser journey](../../apps/web/test/e2e/phase-6-adviser-work-records.e2e.spec.ts) checks progress after reopening a week.

The [placement tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) cover PEF eligibility, signatures, private scans, score corrections, export access and physical certificate receipt on both placement paths. The [Narrative tests](../../apps/web/test/integration/ojt-records.integration.test.ts) cover pre-check settings, revisions and final receipt. The [browser journey](../../apps/web/test/e2e/student-work-records.e2e.spec.ts) covers physical Ledger approval, pending completion, a conflicting WAR correction and explicit Adviser confirmation. The placement tests verify the Manila date of final Narrative receipt, the separate confirmation timestamp, one notification and email job on retry, and read-only WAR and PEF history on both paths.

## Cross-role verification backlog

Check first-login OTP, one-time birthday and gender entry and external deployment counts. Dedicated privacy request routes, links and actions are retired and must stay absent. Verify important notices attempt email even when routine email is disabled.

## Account verification

The [onboarding test](../../apps/web/test/e2e/student-onboarding.e2e.spec.ts) covers a student who already accepted both policies. Verify the full path from invitation through email OTP, policy replacement and onboarding. Check clarification, changed email ownership and notice delivery after correction.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
