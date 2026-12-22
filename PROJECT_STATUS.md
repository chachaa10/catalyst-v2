# Catalyst project status

**Snapshot:** 22 December 2026 UTC · `main` at `db587bc8` plus local planning edits.

All five roles have dedicated plans, implementation breakdowns and gap trackers. Student and Admin have the broadest portal coverage. Company Representative, Company Auditor and OJT Adviser each have a single summary page backed by existing services. All five planning interviews are complete. Implementation counts remain the original snapshot.

## Role coverage

| Role | Documentation | Pages | Action files | Implementation observed |
| --- | --- | ---: | ---: | --- |
| [Student](#student) | Dedicated plan and gap tracker | 40 | 25 | Broad portal coverage. Recruitment and academic handoffs need alignment. |
| [Company Representative](#company-representative) | Dedicated plan and gap tracker | 1 | 0 | Membership summary and separate legacy registration. Recruitment workspace pending. |
| [Company Auditor](#company-auditor) | Dedicated plan through Q97 and gap tracker | 1 | 0 | Open review summary. Core review operations exist. |
| [OJT Adviser](#ojt-adviser) | Plan through Q116, WBS and gap tracker | 1 | 0 | Weekly report and narrative queues. Academic services exist. |
| [Admin](#admin) | Eight rounds complete through Q69 | 33 | 22 | Broad administration workflows. Authority needs reconciliation. |

Counts cover each role group in [SvelteKit routes](apps/web/src/routes). Pages count `+page.svelte` files. Action files count `+page.server.ts` files that export `actions`. One file may handle several actions. Shared authentication routes are excluded. These counts describe source coverage only.

This review inspected source, plans and test inventory. It did not run the application, browser flows, type checks or test suites. Earlier test results cited in role documents apply to their recorded revisions. No role has been certified ready for production by this review.

## Role findings

### Student

[Portal plan](docs/plans/student-portal.md) · [Work breakdown](docs/plans/student-portal-wbs.md) · [Open gaps](docs/plans/student-portal-open-gaps.md) · [Routes](apps/web/src/routes/(student)/student)

- **Present:** Dashboard, onboarding, profile, postings, saved opportunities, applications, offers, external registration, placement, documents, time records, weekly reports, journal, messaging, announcements, schedule and history.
- **Recruitment:** The [posting card](apps/web/src/lib/features/student/recruitment/discovery/posting-card.svelte) still uses allowance amounts. Align discovery, application and acceptance with branch selection, allowance labels, fixed targets, seven-day intake grace and acceptance above target. Verify generic competing outcomes and external placement privacy.
- **Academic and account gaps:** The gap tracker identifies missing workflows for holds, extensions, waived or superseded requirements and announcement publishing. It also flags PDF generation, notification preference storage, email verification and two-factor authentication for follow-up.
- **Release mismatch:** A [concern detail page](apps/web/src/routes/(student)/student/concerns/[case]/+page.svelte) exists despite the decision to defer formal complaints. Check navigation and direct access before release. Keep ordinary adviser support available.

### Company Representative

[Portal plan](docs/plans/employer-portal.md) · [Work breakdown](docs/plans/employer-portal-wbs.md) · [Open gaps](docs/plans/employer-portal-open-gaps.md)

- **Present:** The [home loader](apps/web/src/routes/(employer)/employer/+page.server.ts) lists memberships. [Registration](apps/web/src/routes/(auth)/sign-up/employer) lives under authentication. The [server bridge](apps/web/src/lib/server/ojt/employer.server.ts) supports company information, membership requests, evidence uploads and placement reads.
- **Missing portal workflows:** Company claims and replacement, verification tracking, posting management, applicants, interviews, offers, intern management, contextual messages, calendar and settings.
- **Priority checks:** Exercise approval and successor access across both company portals. Remove hard capacity assumptions from the shared offer flow. Verify that a company match or representative replacement never exposes external placements.

### Company Auditor

[Portal plan](docs/plans/company-auditor-portal.md) · [Work breakdown](docs/plans/company-auditor-portal-wbs.md) · [Open gaps](docs/plans/company-auditor-portal-open-gaps.md)

- **Present:** The [home loader](apps/web/src/routes/(company-manager)/company-manager/+page.server.ts) summarizes open requests. The [server bridge](apps/web/src/lib/server/ojt/company-manager.server.ts) and [verification module](packages/core/src/modules/verification) expose queue, claim, assignment, evidence and decision operations.
- **Missing or incomplete:** Review workspace, durable assignment and automatic release, combined registration decisions, company directory, evidence configuration, renewals, takedowns, suspension, reinstatement, analytics, messages and activity history.
- **Permission mismatch:** [Role defaults](packages/core/src/modules/identity/domain/permissions.ts) grant document downloads and MOA decisions. The [evidence reader](packages/core/src/modules/verification/application/auditor-review-reads.ts) checks download permission. The approved plan allows authorized previews only and assigns MOA decisions to the OJT Adviser. Verify enforcement at file delivery and decision endpoints.

### OJT Adviser

[Home loader](apps/web/src/routes/(adviser)/adviser/+page.server.ts) · [Server bridge](apps/web/src/lib/server/ojt/adviser.server.ts) · [Shared handoffs](docs/plans/cross-portal-workflows.md)

- **Present:** The home page summarizes weekly accomplishment reports and narratives. The bridge includes placement reads, deployment clearance, recording hours, returning reports, narrative decisions, program targets, templates and announcement publishing.
- **Planning complete through Q116** — [Adviser plan](docs/plans/ojt-adviser-portal.md), [WBS](docs/plans/ojt-adviser-portal-wbs.md) and [gaps](docs/plans/ojt-adviser-portal-open-gaps.md) include the BSIS baseline, final navigation, reports, settings and 2FA. Implementation and runtime verification remain pending.
- **Priority checks** — Verify assigned review access, coverage at start and formal holds. Preserve ongoing placements through normal MOA expiry.

### Admin

[Admin routes](apps/web/src/routes/(admin)/admin) · [Server code](apps/web/src/lib/server/admin) · [Browser test inventory](apps/web/test/e2e)

- **Present:** Student records and import, staff invitations and access, terms, courses, sections, companies, memberships, verification assignments, placements, permissions, reports, audit history, archive, data requests and account settings. Seven browser specifications have an `admin` filename prefix.
- **Planning coverage:** The [plan](docs/plans/admin-portal.md), [work breakdown](docs/plans/admin-portal-wbs.md) and [gap tracker](docs/plans/admin-portal-open-gaps.md) record the confirmed scope. Retain the centralized Archive. Exclude dedicated Admin Reports, Placements and Data Requests.
- **Authority mismatch:** The [placement action](apps/web/src/routes/(admin)/admin/placements/[id]/+page.server.ts) calls `endPlacement`. Exclude this action from release one. Verify [staff deactivation](apps/web/src/routes/(admin)/admin/staff/+page.server.ts) protects the last active Auditor and releases unfinished assignments. Check [verification assignment](apps/web/src/routes/(admin)/admin/verification/[id]/+page.server.ts) against shared queue rules.

## Cross-portal priorities

| Area | Roles involved | Acceptance check |
| --- | --- | --- |
| Role migration | All | Preserve accounts, authorized access, history and supported inbound links through the mapping below. |
| Company onboarding | Representative, Auditor, Student | One decision for a new representative-led registration. A student can register an external host without a representative account. |
| Recruitment | Representative, Student, Auditor | Apply the same intake, branch, offer and restriction rules at discovery, submission and acceptance. |
| Placement and MOA | Student, Adviser, Representative, Auditor | Separate confirmation from deployment. Keep external records outside representative access. Enforce adviser ownership of agreements. |
| Continuity | Admin, Auditor, Representative | Test simultaneous staff deactivations, review release, representative vacancy, replacement and revoked access. |
| Placement continuity | All roles | No company suspension or placement exits. Preserve coverage valid at start and distinguish formal holds from ordinary absences. |
| Communication and accountability | All | Recheck access to messages, previews, exports and audit history after role, record or assignment changes. |

### Planned naming migration

| Current | Planned |
| --- | --- |
| `employer` | `company_representative` |
| `company_manager` | `auditor` |
| `/employer` | `/company-representative` |
| `/sign-up/employer` | `/sign-up/company-representative` |
| `/company-manager` | `/auditor` |

## Documentation reconciliation

All five interviews and [Audit D1–D22](docs/specification/DECISION_REGISTER.md) are reflected in the [unified specification](docs/specification/SYSTEM_OVERVIEW.md). Use the [implementation roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) for proposed dependencies, acceptance evidence and release checks. The page and action inventory above retains its original revision. No implementation progress is implied.

- Replace section-level grants with one program owner per term. Preserve ongoing placement responsibility.
- Align the Admin dashboard, centralized Archive, enrollment checks and domain migration before certifying access.
- The [Terms](docs/requirements/archive/Catalyst-Terms-and-Conditions.md) and [Privacy Notice](docs/requirements/archive/Catalyst-Data-Privacy-Notice.md) are stale. Existing seed text still mentions the historical paths. No new policy drafts were issued. Production approval is outstanding.

## Reference documents

Use the [glossary](GLOSSARY.md), [superseded requirements](docs/plans/superseded-requirements.md), [verification policy](docs/plans/company-verification-policy.md), [recruitment lifecycle](docs/plans/recruitment-lifecycle.md), [permissions](docs/plans/permissions-and-visibility.md) and [notification matrix](docs/plans/notification-matrix.md) for intended behavior. The [historical requirements](docs/requirements) provide background. Recheck source and runtime evidence when updating this snapshot.

## BSIS planning update

This documentation update leaves the implementation snapshot above unchanged. See the [five-role baseline](docs/plans/bsis-ojt-cross-role-draft.md) and [decision record](docs/plans/bsis-ojt-gap-review.md). No BSIS workflow has been certified by this update.

Admin maintains programs, terms, sections, assignments and defaults. Preserve authorized pre-semester finalization and locked cohort targets. Plan IS 181 for fourth year, first semester, six units, 486 required, 500 maximum credit, 430 PEF threshold, eight regular hours and Sunday–Saturday weeks with weekly rest. Admin sets required hours. The assigned Adviser configures PEF thresholds and maximum credit. Adviser handles evidence modes, academic reviews, overtime and completion. Exclude Admin termination and internship evidence access.
