# Student portal open gaps

Status as of 2026-12-19 13:30 UTC.

This file tracks residual gaps after the Placement office work (`student/placement`) merged into `student/portal` at `6a5051b8` and the Work & Account office work (`student/work-account`) merged at `22d350a2`.

## Closed on integration branch

The `/privacy` client crash from the Work & Account report is fixed in `40288124`. The privacy and terms copy now load from the client-safe `@catalyst-v2/core/identity-client` entry. Browser confirmation on the main dev server is still pending integration smoke.

The following residuals were found after the m2 review pass and fixed in `db6f5f25`:

- `DocumentSubmissionStatus` in the design-system catalog now includes `superseded` and `waived`.
- `postAnnouncement` and `updateAnnouncement` in the adviser server bridge accept and forward `requiresAcknowledgment`.
- The announcement detail page renders `readError` when the background read action fails.
- Placement-change rows show `Reviewer: Not recorded` when no reviewer exists.

## Open gaps

| Area | Gap | Next step |
| --- | --- | --- |
| Announcement private inquiry | Announcement detail links to `/student/requests/new?announcement=<slug>`, but the m3 requests/new route does not read the `announcement` parameter and requests has no general inquiry kind. | After m3 merges, wire the parameter to an announcement-linked conversation using `ThreadSubjectType.announcement`. Browser-verify the created thread scope. |
| Requirement status producers | `DocumentSubmissionStatus` now allows `superseded` and `waived`, and student display and action guards handle both. No use case or route in the repository can set either status. Verification used temporary SQL fixtures only. | Add an adviser or admin requirement workflow that produces both statuses, or document them as unsupported product states. |
| Announcement publisher UI | Core announcement use cases and the adviser bridge accept `requiresAcknowledgment`. No route under `apps/web/src/routes` publishes or updates announcements, so the flag cannot be set from the app. | Add an adviser or admin announcement publisher route with the acknowledgment toggle and browser-verify it. |
| Prior feedback with terminal statuses | Existing feedback text can remain visible beside `Superseded` or `Waived`. Detail feedback branches depend on prior feedback metadata. | Decide whether terminal statuses hide or label earlier feedback text. |
| Schedule breadcrumb fallback | The `/student/schedule` special case gives `Home > Schedule`, but a future unrouted `/student/<segment>` path can lose its breadcrumb label. | Replace the special case with explicit route metadata when new student routes are added. |
| Main database migration | Migration `20261219110000_announcement_receipts_and_submission_statuses` is merged in `6a5051b8` and applied on the Placement office DB on port 5434. It is not applied to the main local DB. | Apply the migration to the main database during integration. |
| Cross-office links | Links from Placement pages to Recruitment routes return 404 until the Recruitment branch merges. Work & Account merged at `22d350a2`. | Merge m1, then browser-smoke cross-office links on the integration branch. |
| Shared layout findings | Work & Account review found shared account-menu items and the inbox breadcrumb parent link outside owned units and left them unchanged. | Fix in shared student layout and navigation during integration. |
| Printer output | Binary PDF generation is not implemented. Weekly reports use browser print, HTML, and CSV/upload flows. | Keep browser-print output or add a PDF dependency in a separate slice. |
| Hold and extension workflows | Schema has no hold or extension workflow for placements or weekly reports. | Document as unsupported or add schema and staff workflow later. |
| Notification preferences | No per-student notification preference storage exists. The UI states the honest limit. | Document as unsupported until schema and delivery rules exist. |
| 2FA and email verification | Release gaps are stated honestly in the account security UI. | Add identity provider support in a later security slice. |
| m3 seed restoration | Verification removed student5 and student6 sessions and terms acceptances. | Next browser login needs fresh authentication and terms acceptance. |

## Verification notes

- Automated tests, typecheck, and lint were not run for these slices. Verification used Playwright browser checks and database assertions.
- The Placement office synthetic fixtures are documented in `scripts/dev-fixtures/README.md`.
