# Student portal open gaps

See the [final decisions](cross-portal-workflows.md#final-decision-round) and [school policy items](cross-portal-workflows.md#school-policy-follow-up). Documentation does not establish implementation.

Student integration baseline as of 2026-12-19 17:45 UTC.

This file tracks residual gaps after all three office branches (`student/placement`, `student/work-account`, and `student/recruitment`) merged into `student/portal` at `086d1215`, and the student-scope follow-up work merged at `f64abb16` and `38151b14`.

## Closed on integration branch

- The `/privacy` client crash from the Work & Account report was fixed in `40288124`. Privacy and terms copy now load from the client-safe `@catalyst-v2/core/identity-client` entry. Confirmed in the browser at 1440 and 390: `/privacy` and `/terms-and-conditions` render with no client error, including client navigation from the student account menu.
- `studentBreadcrumbs` now treats exact navigation matches as exact (`apps/web/src/lib/features/student/navigation.ts`). `/student/inbox` and account routes show their real label instead of `Student`, and `/student/inbox/<thread>` links back to Inbox in the breadcrumb.
- The pending migration `20261219110000_announcement_receipts_and_submission_statuses` is applied on the main local database.
- The merged student portal passed browser smoke on the main dev server: 26 static routes at 1440 and 25 routes at 390 with no horizontal overflow or page errors, plus 14 client-side sidebar transitions across Recruitment, Placement, and Work & Account routes.
- Announcement private inquiry is wired in `a3bbddf5` (`fix/feat` merged at `38151b14`). `/student/requests/new?announcement=<slug>` shows an announcement-specific form, creates or resumes exactly one `ThreadSubjectType.announcement` conversation per student and announcement under an advisory lock, stores the initial message, supports inbox listing/reply, validates input, rejects inaccessible/archived announcements, blocks the generic inbox start path, and enforces student isolation. Independent reviews passed after fixing type-contract, concurrency, nonce, participant-repair, and closed-thread-copy findings.
- Terminal requirement feedback is handled in `f64abb16`. For `superseded` and `waived`, detail pages render one neutral terminal alert with earlier reviewer text clearly labeled below it and keep non-terminal feedback unchanged.
- Student breadcrumbs now come from explicit route metadata in `f64abb16`. Known routes keep their links and active sidebar state, schedule renders `Home > Schedule`, and unknown nested paths fall back to human-readable labels instead of `Student`/reused account labels.

The following residuals were found after the m2 review pass and fixed in `db6f5f25`:

- `DocumentSubmissionStatus` in the design-system catalog now includes `superseded` and `waived`.
- `postAnnouncement` and `updateAnnouncement` in the adviser server bridge accept and forward `requiresAcknowledgment`.
- The announcement detail page renders `readError` when the background read action fails.
- Placement-change rows show `Reviewer: Not recorded` when no reviewer exists.

## Shared recruitment changes after the integration baseline

The [representative delivery plan](employer-portal-wbs.md) tracks these changes across both roles. Earlier smoke results do not verify these decisions.

- [Branch intake tests](../../apps/web/test/integration/posting-takedown.integration.test.ts) verify search, bookmarks, direct links and final submission at the Manila cutoff before the worker runs. Verify draft recovery across closure separately. Remove monetary sorts and posting schedule filters.
- [Offer tests](../../apps/web/test/integration/offer-lifecycle.integration.test.ts) verify independent expiry and acceptance above target. Both race orders and retries leave one placement pending requirements. [Browser tests](../../apps/web/test/e2e/offer-lifecycle.e2e.spec.ts) cover assigned Adviser approval and both student responses.
- Preserve previous attempts, optional attendance replies, changed-branch consent and generic competing closures. Never disclose the selected company.
- Keep external placement access restricted after a company claim. Test denial of all representative access, student document submission, confidential evaluation channels and separate deployment clearance.

## Open gaps

| Area | Gap | Next step |
| --- | --- | --- |
| Requirement status producers | `DocumentSubmissionStatus` now allows `superseded` and `waived`, and student display and action guards handle both. No use case or route in the repository can set either status. Verification used temporary SQL fixtures only. | Add an adviser or admin requirement workflow that produces both statuses, or document them as unsupported product states. |
| Announcement publisher UI | Core announcement use cases and the adviser bridge accept `requiresAcknowledgment`. No route under `apps/web/src/routes` publishes or updates announcements, so the flag cannot be set from the app. | Add an adviser or admin announcement publisher route with the acknowledgment toggle and browser-verify it. |
| Printer output | Binary PDF generation is not implemented. Weekly reports use browser print, HTML, and CSV/upload flows. | Keep browser-print output or add a PDF dependency in a separate slice. |
| Hold and extension workflows | Schema has no hold or extension workflow for placements or weekly reports. | Document as unsupported or add schema and staff workflow later. |
| Notification preferences | No per-student notification preference storage exists. The UI states the honest limit. | Document as unsupported until schema and delivery rules exist. |
| 2FA and email verification | Release gaps are stated honestly in the account security UI. | Add identity provider support in a later security slice. |

## Verification notes

- Phase 4 [external host browser flow](../../apps/web/test/e2e/external-host.e2e.spec.ts), [queue integration](../../apps/web/test/integration/verification-queue.integration.test.ts) and [file access integration](../../apps/web/test/integration/file-access.integration.test.ts) verify business-only host proposals and denial of representative access to external placements after a claim. Student document submission, confidential evaluation channels and separate deployment clearance remain under later phases.
- Automated tests, typecheck, and lint were not run for these slices. Verification used Playwright browser checks and database assertions.
- The Placement office synthetic fixtures are documented in `scripts/dev-fixtures/README.md`.
- Final merged-branch browser smoke verified the announcement inquiry flow on the main dev server and restored the main local database to its prior table-count baseline.

## BSIS verification backlog

Compare existing forms, fixtures and server checks against [BSIS acceptance](student-portal-wbs.md#bsis-work-and-acceptance). Check for supervisor profile dependencies, premature full-folder restrictions, fixed week starts, unbounded credit, late PEF access and duplicate evidence. These are verification tasks, not confirmed defects.

## Round 9 scope

The acknowledgment fields above describe earlier implementation evidence. Omit announcement acknowledgment and publisher tracking from the release. Verify personal unread state, Edited labels and automatic PEF availability notices.

## Cross-role verification backlog

Check first-login OTP, one-time birthday and gender entry, corrected WAR history, and external deployment counts. Remove any remaining dedicated privacy request links and actions. Verify important notices attempt email even when routine email is disabled.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).

## Account verification

The [onboarding test](../../apps/web/test/e2e/student-onboarding.e2e.spec.ts) covers a student who already accepted both policies. Verify the full path from invitation through email OTP, policy replacement and onboarding. Check clarification, changed email ownership and notice delivery after correction.
