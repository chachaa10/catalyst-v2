# OJT Adviser implementation gaps

## Release hold · 30 December 2026

Program heads should confirm each cohort’s hours, evaluation threshold and credit ceiling. The OJT coordinator must resolve revised Week 1 dates and changes to submission mode for work already in progress. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Earlier findings

Static inspection of main at db587bc8 with local planning edits. See the [first-release plan](ojt-adviser-portal.md) and [work breakdown](ojt-adviser-portal-wbs.md). No runtime tests or database checks were performed during drafting.

## Priority findings

| Area | Evidence | Required follow-up |
| --- | --- | --- |
| Scope matching | In the [placement workflow](../../packages/core/src/modules/placements/persistence/prisma-placement-workflow-repository.ts), adviserIdForScope selects the most recent active match on section, program or term. The adjacent assignment check also uses alternatives. Year level is absent from these comparisons. | A shared term alone can select an unrelated Adviser. Require the same program and term. Confirm new sections inherit access. Distinguish eligible readers from the accountable reviewer. |
| Assignment model | [Academic schema](../../packages/db/prisma/schema/academics.prisma) supports optional program, year and section filters. [Admin section courses](../../apps/web/src/routes/(admin)/admin/section-courses) and [academic persistence](../../packages/core/src/modules/academics/persistence/prisma-academics-repository.ts) create section-based grants. [Placements](../../packages/db/prisma/schema/placements.prisma) have a separate adviser reference. | Replace section grants with one active owner per program and term. Review existing broad grants before migration. Trace reassignment, revocation, restoration, placement references and pending reviews. Preserve assignment history. |
| Target ownership | [Role defaults](../../packages/core/src/modules/identity/domain/permissions.ts) and the [Adviser bridge](../../apps/web/src/lib/server/ojt/adviser.server.ts) permit program target updates. | Separate Admin default changes from justified Adviser overrides. Restrict changes to pre-lock preparation under Q29–31. Verify that later changes cannot silently rewrite confirmed targets. |
| Home and actions | The [only Adviser route](../../apps/web/src/routes/(adviser)/adviser/+page.server.ts) loads counts and up to five weekly and narrative items each. The [page](../../apps/web/src/routes/(adviser)/adviser/+page.svelte) presents a summary. | Trace each intended review from a roster or queue to an authorized detail page and decision. Bridge functions alone do not establish a usable portal. |
| Staff boundaries | The [Admin placement route](../../apps/web/src/routes/(admin)/admin/placements/[id]/+page.server.ts) exposes an end action. Legacy company reviewer permissions include MOA decisions. | Align academic authority with the Adviser plan and administrative responsibilities. Verify the actual service checks before changing access. |

## Round 1 follow-up

- Verify that an unassigned student can still accept an eligible internal offer. Check the Admin alert, deferred academic work and clearance gate on both paths.
- Trace automatic placement continuity across term closure. A closed term must not restore the entire section. Test overlap with a new term assignment under Q10.
- Audit recruitment data returned to the roster and dashboard. Counts must not expose application records or private messages. Include pending academic actions, progress and analytics in the future home.

## Round 2 follow-up

- The [program hours command](../../packages/core/src/modules/academics/application/programs.ts) accepts actor, program ID and minutes. It lacks a justification input. Verify pre-semester locking and denial of subsequent edits.
- Verify that a stored section choice never confers access after revocation. Cover continuing placements without exposing the rest of a closed section.
- Compare summary counts with the authorized roster. Keep critical flags separate from routine work and protect recruitment details before confirmation.

## Round 3 follow-up

- Trace the locked target across the roster, student progress, representative summaries, eligibility and reminders. Preserve the original course target for continuing students.
- Test prior-term section navigation without broad historical access. Separate course continuity from host authorization and agreement expiry.
- Check aggregate dashboard queries, saved roster filters, individual approval guards and reminder deduplication across delivery channels.

## Round 4 follow-up

- Check attendance, clearance, notifications and reports for a company end-date dependency. Semester closure cannot stop an otherwise authorized internship.
- Check both placement paths for academic relevance gates. Distinguish Adviser review from representative posting eligibility. Verify the Q36 conversation and revision paths separately.

## Round 5 follow-up

- Compare the existing acceptance, MOA and SCR folder with Q44. Verify support for two private ID copies and COM, separate agreement coverage and retained evidence versions.
- Test an existing institutional agreement, a new upload and a host requesting different wording. Confirm the handoff when a student seeks another company after placement confirmation.
- Verify that template and requirement distribution cover all assigned sections even when the dashboard shows one section. Check who can see personal evidence through lists, previews, exports and links.

## Round 6 follow-up

- Trace MOA confirmation independently from complete initial clearance. Verify Week 1 submission, official start derivation and delayed credit release on both paths.
- Verify shared agreement links and four submission modes without cross-student file access.

## Cross-role checks

- The Adviser bridge exposes placement reads, clearance, weekly hour recording and returns, narrative decisions, program operations, announcements and templates. Verify the input, authorization and effects behind each action.
- Reconcile the [Student gaps](student-portal-open-gaps.md) for requirement waivers, superseded submissions, announcements, PDF evidence, holds and extensions. Test corrections and final completion separately.
- Verify MOA ownership, private journals, external placement isolation, confidential evaluations, formal hold restrictions and individual student notifications.
- Keep school decisions on official targets, evidence, signature policy, confidentiality, retention and outage procedures distinct from implementation defects.

## Phase 6 implementation update

The [deployment and work-records integration suite](../../apps/web/test/integration/deployment-work-records.integration.test.ts) verifies assigned Adviser review of MOA coverage, the five initial requirements under four submission modes, Week 1 deployment, individual time record review, formal holds, overtime authorization and ceilings, summary reconciliation and signed WAR versions. New [placement workspace](../../apps/web/src/routes/(adviser)/adviser/placements), [weekly report queue](../../apps/web/src/routes/(adviser)/adviser/war) and [school forms](../../apps/web/src/routes/(adviser)/adviser/templates) routes expose the actions. The findings above remain background for other rounds.

## BSIS verification backlog

The Phase 6 checks for overtime authorization by date, weekly rest flags, repeated credit release and summaries pass in the [deployment and work-records suite](../../apps/web/test/integration/deployment-work-records.integration.test.ts). Keep policy exceptions in the [policy backlog](bsis-ojt-cross-role-draft.md#policy-backlog).

## Communication and report checks

Trace eligibility events, publication-time audience selection, historic acknowledgment flags, inbox initiation and scope checks against [Round 9](ojt-adviser-portal-wbs.md#round-9-acceptance). Confirm score access independently for each export type.

## Round 10 verification backlog

- Verify the Adviser authentication flow against [SEC-03](../requirements/Catalyst-Non-Functional-Requirements-v2.md). Schema or plugin references alone do not demonstrate first-login email OTP enforcement, sensitive-change reauthentication or session revocation.
- Compare existing route coverage against the [final release checks](ojt-adviser-portal-wbs.md#round-10-release-checks). Test field permissions, cross-term access, combined weekly work, scoped history and irreversible completion. These checks remain unexecuted.

## Phase 7 verification

The [WAR correction tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) verify both placement paths at 435 → 425 → 435 and 490 → 480 → 490 hours. Student and Adviser totals agree. A shortfall blocks clearance while preserving signed evidence and receipts. The [Adviser journey](../../apps/web/test/e2e/phase-6-adviser-work-records.e2e.spec.ts) checks progress after reopening a week.

The [placement tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) cover PEF eligibility, signatures, private scans, score corrections, export access and physical certificate receipt on both placement paths. The [Narrative tests](../../apps/web/test/integration/ojt-records.integration.test.ts) cover pre-check settings, revisions and final receipt. The [browser journey](../../apps/web/test/e2e/student-work-records.e2e.spec.ts) covers physical Ledger approval, pending completion, a conflicting WAR correction and explicit Adviser confirmation. The placement tests verify the Manila date of final Narrative receipt, the separate confirmation timestamp, one notification and email job on retry, and read-only WAR and PEF history on both paths.

## Cross-role verification backlog

Inspect existing section grants for competing owners before migration. Check the locked cohort snapshot covers all three settings. Verify corrected credit below threshold does not erase signed evidence or unlock completion early.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
