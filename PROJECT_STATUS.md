# Catalyst project status

**Snapshot:** 22 December 2026 UTC, `main` at `db587bc8` plus local planning edits.

All five roles have plans, work breakdowns and gap trackers. Student and Admin have the broadest portal coverage. Company Representative, Company Auditor and OJT Adviser each have a summary page backed by existing services. All five planning interviews are complete. Implementation counts come from the original snapshot.

This review inspected source, plans and test inventory. It did not run the app, browser flows, type checks or test suites. Earlier test results in role documents apply to their recorded revisions. No role is certified ready for production.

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
- **Permission mismatch:** [Role defaults](packages/core/src/modules/identity/domain/permissions.ts) grant document downloads and MOA decisions. The [evidence reader](packages/core/src/modules/verification/application/auditor-review-reads.ts) checks download permission. The approved plan allows previews only and assigns MOA decisions to the OJT Adviser. Verify enforcement at file delivery and decision endpoints.

### OJT Adviser

[Plan](docs/plans/ojt-adviser-portal.md) · [WBS](docs/plans/ojt-adviser-portal-wbs.md) · [Gaps](docs/plans/ojt-adviser-portal-open-gaps.md) · [Shared handoffs](docs/plans/cross-portal-workflows.md)

- **Present:** The home page summarizes weekly accomplishment reports and narratives. The bridge covers placement reads, deployment clearance, recording hours, returning reports, narrative decisions, program targets, templates and announcement publishing.
- **Planning complete through Q116.** Implementation and runtime verification remain pending.
- **Priority checks:** Verify assigned review access, coverage at start and formal holds. Preserve ongoing placements through normal MOA expiry.

### Admin

[Plan](docs/plans/admin-portal.md) · [WBS](docs/plans/admin-portal-wbs.md) · [Gaps](docs/plans/admin-portal-open-gaps.md) · [Routes](apps/web/src/routes/(admin)/admin)

- **Present:** Student records and import, staff invitations and access, terms, courses, sections, companies, memberships, verification assignments, placements, permissions, reports, audit history, archive, data requests and account settings. Seven browser specs have an `admin` filename prefix.
- **Authority mismatch:** The [placement action](apps/web/src/routes/(admin)/admin/placements/[id]/+page.server.ts) calls `endPlacement`. Exclude this action from release one. Verify [staff deactivation](apps/web/src/routes/(admin)/admin/staff/+page.server.ts) protects the last active Auditor and releases unfinished assignments. Check [verification assignment](apps/web/src/routes/(admin)/admin/verification/[id]/+page.server.ts) against shared queue rules.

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
