# Phase 6 code review

- **Branch:** `phase-6-deployment-work`
- **Fixed point:** `main` (`280c6a83`, merge-base `63b33725`)
- **Commits reviewed:** `6af7671c` through `d8a1f517`
- **Spec sources:** issue #152 and tickets #153–#158
- **Review date:** 27 December 2026

## Follow-up review · 28 December 2026

This assessment covers the local worktree on top of `d8a1f517`. The findings below the historical report heading describe the original diff. Their line numbers and counts apply to that version.

### Standards

- **Transport and presentation (1–4, 9–10).** The routes decode form inputs, return scoped summaries and check file access in core. The weekly report editor supports holidays and rejects invalid or duplicate markers. Student and adviser browser tests cover these flows.
- **Persistence and access (5–8).** The follow-up migration adds foreign keys and checks. Coverage verifies supporting files and scope. Summary and shared agreement pages fetch 20 rows plus one lookahead. Credit checks use the full coverage history independently of pagination. Requirement modes use shared rules.
- **Maintainability.** The changes consolidate week boundaries, decision schemas and blocked messages, replace placeholder mappings and remove unused repository methods. The six original design observations are qualitative and have no automated completion count.

### Specification and tickets #152–#158

- **6.1–6.2.** The changes cover proposals, template versions, linked coverage, requirement modes and credit withholding.
- **6.3–6.4.** The changes cover Sunday weeks, rest days, Ledger output, signed versions, individual and batch review, deployment, holds, reopening and credit release.
- **6.5–6.6.** Credit and time entry use the placement daily limit. Integration cases cover a later setting change, page boundaries, summary reconciliation and representative isolation.
- **Migration assumption.** Existing placements inherit the limit in effect when the migration runs. Historical limits were unavailable. Missing or invalid settings default to 480 minutes. New placements retain the limit at creation.

### Verification

The final `bun run check` passed, including 11 architecture tests and zero Svelte diagnostics. All 13 tests in the deployment and isolation suites passed again after the decision schema changes. These tests overlap with the six-file run.

The earlier local runs passed 833 unit and component tests, 53 integration tests across six files and eight browser tests without retries. The browser runs covered the Phase 6 adviser and student work record specs. The integration setup applied the migrations to an isolated database. A production upgrade with existing data remains untested.

## Historical report · 27 December 2026

## Standards

### Documented-standard violations

1. **New transport routes bypass Effect Schema contracts.** ADR 0002 §3 (“Transport Boundary”) and AGENTS.md “Effect first”.
   - `apps/web/src/routes/(adviser)/adviser/placements/[placement]/+page.server.ts` parses `FormData` with ad hoc `textOf` and `optionalTextOf` helpers and passes raw strings into use cases. `configureRequirementSubmissionMode` still accepts `mode: string` and validates by scanning `validModes`. `apps/web/src/routes/(adviser)/adviser/war/+page.server.ts` does `Number(recordedRaw)` and passes the result directly.
   - `apps/web/src/lib/server/student/work/war.server.ts:157-211` `daysFromForm` hand-parses `status_` fields and silently drops invalid values. It should use `warDraftFormSchema` and map schema failures to field-level errors.
   - No new `work-records.contract.ts` exists. `ojt-records.public.ts:328-388` exports use cases and port row types directly. `war.contract.ts:21` adds `status: Schema.optional(Schema.Literals([...]))` instead of reusing domain status definitions.

2. **Transport exposes internal IDs and persistence-shaped rows to the browser.** ADR 0002 §1/§3 (“Presentation Models share only contract types, never domain entities or persistence rows”) and SEC-05.
   - `apps/web/src/routes/(adviser)/adviser/placements/[placement]/+page.server.ts:52-80` returns `summary`, `coverages`, `holds` and `overtime` directly from the load result.
   - `summary.placement` is `WorkPlacementContext`, which contains `studentEmail`, `studentId`, `adviserId`, `companyEmployerUserId`, `externalRequestId`, `programId`, `termId`, `sectionId` and other repository fields.
   - `coverages`, `holds` and `overtime` expose `placementId`, `studentId`, `verifiedById`, `createdById`, `decidedById`, `documentId` and other persistence fields. `ojt-records.public.ts:350-360` exports these port row types as public results.

3. **Presentation UI violates standing admin form and feedback rules.** AGENTS.md “Standing product and admin UI defaults”.
   - New forms in `apps/web/src/routes/(adviser)/adviser/templates/+page.svelte:87`, `apps/web/src/routes/(adviser)/adviser/war/+page.svelte:77,124,136` and `apps/web/src/routes/(adviser)/adviser/placements/[placement]/+page.svelte` use plain `<form method="POST">` with no `use:enhance`, pending state, disabled submit, `aria-busy` or gerund submit label.
   - `[placement]/+page.server.ts:35-43` returns `fieldErrors`, but `[placement]/+page.svelte:59-64` renders only `form.error`. The same applies to the war and templates routes.
   - Success feedback uses top-of-page alerts for every action instead of in-place confirmation, toast, or destructive-action confirmation and toast.

4. **Error handling hides failures and renders raw values.** AGENTS.md “Error handling” and “Mutation feedback”.
   - `[placement]/+page.server.ts:70-74` swallows failures from `readAdviserRequirements`, `listMoaCoverages`, `listPlacementHolds` and `listOvertimeAuthorizations` as `[]` or `null`. Database failures render empty states and are not logged or shown.
   - `requirements-review.ts:132-135,223-226` and `war.ts:274-277` discard failures with `.pipe(Effect.ignore)` on `reconcilePlacementCreditRelease`.
   - Success messages interpolate raw enums and slugs: `placements/[placement]/+page.server.ts:206` (`${result.value.mode}`), line 234 (`result.value.status.replaceAll("_", " ")`), line 257 (`status ${result.value.status}`) and `war/+page.server.ts:82,133` (`submissionId`).

5. **New schema omits foreign keys and database constraints.** NFR v2 REL-01.
   - `packages/db/prisma/schema/placements.prisma:194-279` declares `PlacementMoaCoverage.documentId`, `coveredProgramId`, `verifiedById`; `PlacementHold.createdById`, `releasedById`; and `OvertimeAuthorization.studentId`, `documentId`, `decidedById` as bare `BigInt` fields without relations.
   - `20261232000000_deployment_work_records/migration.sql:164-182` adds foreign keys only for `placement_id`. There are no foreign keys to `users`, `files` or `programs`. There are no checks for `ends_on >= starts_on` or `max_minutes > 0`.

6. **MOA coverage trusts an arbitrary file slug.** SEC-01 and SEC-06.
   - `prisma-work-records-repository.ts:650-722` `createMoaCoverage` resolves `documentId` by `db.file.findUnique({ where: { slug } })` and stores the result without checking `uploadedById`, `scanStatus` or placement ownership.
   - `createOvertimeAuthorization` performs ownership and scan-status checks, but the MOA path does not. An adviser can attach another user’s unverified or infected file slug.

7. **New queries are unbounded and introduce N+1 reads.** NFR v2 PERF-02.
   - `work-records.ts:766-792` `readAdviserWorkSummaries` loads every placement and calls `creditFor` in `Effect.forEach(..., { concurrency: 1 })`. Each placement triggers `readCreditFacts` queries. `readRepresentativeInternSummaries` repeats this pattern. There is no limit or pagination.
   - `prisma-work-records-repository.ts:1009-1020,1081-1096,1132-1148` runs `readFileSlug` per row in `Effect.forEach(..., { concurrency: 1 })`. `listSharedMoaCoverages` is also unbounded across all placements.

8. **OJT records persistence reaches into requirements tables and duplicates their rules.** ADR 0002 vertical slices.
   - `prisma-work-records-repository.ts:355-476` defines `requirementScopeWhere` and `initialRequirementsClearedFor`, then queries `db.requirement` and `db.documentSubmission` directly. It reimplements requirements scope filtering and satisfaction instead of using the requirements facade or port.
   - `RequirementSubmissionMode` and `requirementSubmissionModeOf` live in `ojt-records/domain/work-eligibility.ts:3-24`, while requirements imports them from `@core/modules/ojt-records/ojt-records.public`.

9. **Download endpoint makes an access decision in transport.** ADR 0002 §3.
   - `apps/web/src/routes/(adviser)/adviser/templates/file/[kind]/+server.ts:14-36` calls `requireAdviser` from `adviser-session.server.ts:6-28`, which rejects by role and email verification. `openOjtTemplate` already authorizes the actor. The route should resolve the session actor and call the authorized use case.

10. **New transport and presentation flows lack browser-level tests.** ADR 0002 Testing and AGENTS.md “Testing”.
    - The diff adds three Adviser route areas and a Company Representative page, but no e2e spec. `deployment-work-records.integration.test.ts` exercises only core facade use cases. There is no transport-level test for the new routes or the template download route.

### Baseline smells (judgement calls)

#### Duplicated Code
- `work-records.ts:38-49` defines two identical helpers, `nullableReason` and `nullableText`.
- Submission modes are redeclared in `work-eligibility.ts:3-11`, `requirements-review.ts:22-27` (`validModes`), `requirements-row-schemas.ts:36-41` and `apps/web/src/lib/features/student/requirements/types.ts:64,157`.
- Week-start logic appears four times: `records-workflow.ts:25-31`, `time-calendar.ts:60-64`, `ojt-records-view.ts:548-553` and `apps/web/src/lib/ojt/week.ts:26-31`.
- `requirements-view.ts:965-966` computes `requirementSubmissionModeOf(submissionMode) !== "physical"` even though `modeAllowsDigital` exists.
- Review reason length is validated in both `requirements-review.ts:113-115` and `prisma-requirements-repository.ts:2063-2065`.
- `recordingBlockedMessage` repeats the same sentences as `ojtRecordsConflictCopy.recording_blocked`.
- `adviser-session.server.ts:6-28` duplicates `student/session.server.ts` role-guard logic.

#### Mysterious Name / placeholder mapping
- `prisma-work-records-repository.ts:335-361` `mapOvertime` has placeholder output and a dead conditional: `decidedByName: null`, `decisionReason: row.status === "denied" ? null : null`, `documentFileName: null`; `id` is populated from `documentId` instead of the authorization row id.
- `mapMoa` sets `verifiedByName: null` and `mapHold` sets `createdByName: null`, while the ports expose those fields.
- `work-eligibility.ts:125` has an identity wrapper `blockedReasonOf`, and `RecordingBlockedReason` includes `"no_placement"` though `recordingBlockedReason` never returns it.
- `prisma-work-records-repository.ts:1268-1270` reports an already released hold as `"hold_not_found"` instead of `"hold_already_released"`.
- `work-records.ts:934,961,979` uses database reason `"confirm_moa_coverage"` for credit release, and `releaseCreditOnce` uses `"save_report_decision"` for a placement update.

#### Speculative Generality / Middle Man
- `apps/web/src/lib/ojt/week.ts:33-37` keeps `mondayOf = weekStartOf` and `nextMonday = nextWeek` aliases with no callers.
- `work-records.ts:891-899` `readWorkCreditSummary` only delegates to `readPlacementWorkSummary`.
- `requirements-review.ts:22-27,49` manually defines and scans `validModes` even though the repository input type constrains the mode.

#### Primitive Obsession / type looseness
- `war-reports.ts:111,157` uses `dayStatus: string | null` and `restProblem: string | null` instead of domain literal types.
- `war.contract.ts:21-23` and `war.server.ts:158-166` repeat status literals.
- `work-records.ts` accepts `mode: string` and `decision: string` and validates raw strings repeatedly.
- `requirements-view.ts` repeats `import("@core/modules/ojt-records/ojt-records.public").RequirementSubmissionMode` five times.

#### Shotgun Surgery
- The Sunday-to-Saturday week change edits `records-workflow.ts`, `time-calendar.ts`, `ojt-records-view.ts`, `apps/web/src/lib/ojt/week.ts`, `war-reports.ts`, `war-week-list.svelte` and multiple fixtures. One business rule should have one owner.

#### Data Clumps
- `WorkPlacementContext` carries 32 fields through every use-case query and is returned wholesale to routes. A narrower summary read model and contract DTO would reduce coupling.

## Spec

### (a) Missing or partial requirements

- **Student MOA terms and proposal flow is absent.** The diff only adds adviser `confirmMoaCoverage`. There is no blank school MOA presented from activation, no student proposal, no company-authored terms and no pre-review non-covering draft state.
  - Spec: “As a student, I want to present the school MOA terms first and propose a revision or company-authored agreement for Adviser review, so that an unresolved draft never grants coverage or cancels my placement.”
  - Ticket #153: “Present the blank school MOA template first from student activation. A proposed revision or company terms stay non-covering until Adviser review.”

- **Endorsement variants and template version pinning are not delivered.** The template library still has one `endorsement_letter` kind. Nothing distinguishes general and named letters. No submission or version row stores the assigned template version used.
  - Ticket #153: “Endorsement supports general and named letters and keeps the assigned template version.”

- **Ledger output is mostly a stub.** `readStudentLedger` always returns `departmentPeriods: []` and writes “Department periods: enter dated rotations on the printed form.”
  - Spec: “Add a prefilled Apprentice Ledger output from placement, student and department-period facts without adding credit.”

- **Student-facing delivery is missing for several new actions.** There is no student route for overtime authorization submission, Ledger output, work credit summary or placement holds. The new facade functions are not reachable from student UI.
  - Spec: “As a student, I want to submit a signed overtime letter…” and “As a student, I want my summary to show rendered, verified, pending, withheld, credited and remaining minutes against my locked target.”

- **Individual time-record adviser review is missing.** Only weekly report approval and batch review exist. `time_entry: ["read", "decide"]` was granted to advisers, but there is no individual time-record approve, return or correction use case or route.
  - Spec: “Add Adviser review for individual time records and batch weekly review.”
  - Ticket #154: “Advisers can review and correct work records.”

- **Rest-day model is incomplete.** Day markers are `worked`, `absent`, `no_duty` and `day_off`. There is no nonworking holiday marker.
  - Spec: “Full weeks need a qualifying day off, no-duty day or nonworking holiday day.”
  - Ticket #154: “Add day markers Worked, Absent, No Duty and Day Off.”

- **Clearer scan of unchanged content is not implemented.** Every submit creates a new `WeeklyReportVersion` with the next revision. There is no unchanged-content branch that keeps the existing structured version. Version `summary` stores only accomplishments, not day statuses or time-record snapshot.
  - Ticket #154: “Permit a clearer scan of unchanged content and require a fresh signature for material changes.”

- **PEF eligibility is only corrected in the new summary object.** Existing requirement/PEF gates still derive hours from raw approved rendered minutes and target hours.
  - Spec: “PEF eligibility derived from official credited hours at the locked threshold, not from rendered or target hours.”
  - Spec: “PEF unlock uses the locked PEF threshold against official credit.”

- **Testing decisions are only partly met.** No pure unit tests were added for day splitting, rest qualification, overtime allocation, credit capping or summary math. External isolation is tested only through the summary list and one direct read. There is no claim/replacement test across lists, counts, searches, exports and files. Several denied direct-request paths are untested, including wrong company/program, removed assignment, closed-placement writes and expired coverage for a new starter. `IMPLEMENTATION_CHECKLIST.md` marks all of 6.1–6.6 complete.
  - Spec: “Add pure unit tests for day-splitting, week boundaries, rest-rule qualification, overtime coverage allocation, credit capping and summary math where exhaustive timing cases are cheaper than database setup.”
  - Spec: “Test external isolation after a company claim or replacement across lists, counts, searches, direct links, exports and files.”
  - Spec: “Update the checklist only when each package has passing tests.”

### (b) Scope creep and unrelated changes

- New permission grants have no matching use cases: `auditor` got `placement_hold: read`, `admin` got `moa: read`, and `adviser` got `time_entry: decide`. Only the adviser time-entry review and Auditor/Adviser MOA reads have partial consumers; the rest are unused grants.
- The new `WorkRecordsRepository` includes unused methods `listForStudent` and `readRepresentativePlacementBySlug`.
- The checklist and status docs were updated to mark Phase 6 complete while the gaps above remain.
- The template publishing authorization change in `prisma-ojt-template-repository.ts` is adjacent security work. It is reasonable but not described in the Phase 6 tickets.

### (c) Implemented but wrong behaviour

- **Active placements with no coverage bypass MOA recording rules.** `recordingBlockedReason` treats `placementStatus === "active" && coverages.length === 0` as `legacyActive` and returns `null`. Any active placement with no coverage rows can record attendance and WAR submission.
  - Ticket #155: “Open attendance and signed WAR submission when recording eligibility holds: confirmed placement, confirmed notarized MOA coverage for the date and no formal hold.”
  - Spec: “Recording eligibility means a confirmed ongoing placement, confirmed notarized MOA coverage covering the work date, no formal hold on that date and authorized placement dates.”

- **Credit can clear with no requirements and no notarized coverage.** `initialRequirementsClearedFor` returns `true` when no pre-deployment requirements exist and does not independently require valid notarized coverage. The overtime test creates a placement with zero requirements and receives official credit.
  - Spec: “Credit eligibility requires all mandatory initial requirements in accepted, waived or satisfied physical/digital states plus notarized coverage.”
  - Ticket #155: “Withhold official credit until every mandatory initial requirement passes.”

- **Daily split hard-codes 480 minutes.** `computePlacementCredit` uses `defaultDailyLimitMinutes` instead of `hours.daily_limit` or the locked cohort setting. Time entry validation uses `hours.daily_limit`, so credit and attendance can disagree.
  - Spec: “Do not hard-code BSIS numeric settings outside cohort configuration. Apply BSIS behavior only to configured cohorts and use locked placement snapshots.”

- **Credit computation silently switches to legacy mode when the PEF snapshot is null.** `creditFactsInput` sets `approvedTotalMinutes` whenever `pefThresholdHoursSnapshot === null`, disabling daily split and overtime authorization.
  - Spec: “PEF unlock uses the locked PEF threshold against official credit.”

- **Requirement mode readiness is wrong for physical and either modes.** In `folderSlotReady`, `mode === "physical"` returns ready even for a missing requirement with no recorded receipt. For `either`, `core.latestSubmission?.physicalReceivedAt !== null` evaluates `undefined !== null` as true when no submission exists.
  - Ticket #155: “Physical-only needs recorded receipt. Both needs both. Either needs one.”

- **Coverage scope fields are inert.** `coveredProgramId` and `coveredWorkplace` are stored but never compared with the placement program or workplace in `moaCoverageValidOn` or recording checks. `confirmMoaCoverage` accepts coverage with only an agreement reference and no supporting file. `createMoaCoverage` does not check document ownership or scan status.
  - Ticket #153: “Add a notarized coverage record linked to a placement and optional shared agreement reference, covered dates, program, workplace scope and supporting file.”
  - Spec: “Advisers verify coverage, covered dates, notarization and scope.”

- **Renewal coverage after official start is rejected.** `confirmMoaCoverage` throws `coverage_before_start` when `officialStartDate < coveredFrom`. After a valid start, adding later renewal coverage is rejected.
  - Spec: “Once a placement starts under valid coverage, ordinary expiry after that start does not interrupt recording, verified work or credit for that placement.”

- **Rest-rule loophole allows worked days to satisfy the rest check.** `finalizeDraftStatuses` resets only `day_off` on worked days. A student can mark a worked date `no_duty` or `absent` and `warQualifiesAsRest` will count it as a rest day. `warRestViolation` also skips the check when `dayStatuses` is null.
  - Ticket #154: “Require one qualifying rest day in a full week while exempting partial first and last weeks. Flag seven-duty-day weeks for Adviser resolution before credit.”

- **Signed content hash omits material fields.** `warContentHash` includes accomplishments, record slugs and rendered minutes only. It excludes `dayStatuses`, `timeIn`, `timeOut` and `breakMinutes`. Changing a day marker or work times without changing rendered minutes leaves the content hash unchanged.
  - Ticket #154: “Preserve an immutable signed WAR version per submission… require a fresh signature for material changes.”

- **Week 1 deployment does not update placement status and can silently never deploy.** `deployPlacementTx` sets `deployedAt` and `officialStartDate` only. It does not transition placement status. It also returns without deploying unless the approved week equals `startOfWeekDateOnly(confirmedAt)`, so a first approved report in a later week never establishes start or deployment.
  - Spec: “Verification sets the official start, deployment timestamp and status independently from credit clearance.”

- **Credit release errors are swallowed.** `reviewRequirementSubmission` and `decideWar` call `reconcilePlacementCreditRelease(...).pipe(Effect.ignore)`. A failure can leave clearance state committed with no credit-release audit or notice and no visible error.
  - Spec: “Commit business state, audit entries and notice intent together.”
  - Spec: “Never leave a mutation silent.”

- **Repeated clicks duplicate holds and overtime submissions.** `createPlacementHold` and `submitOvertimeAuthorization` have no idempotency key or duplicate check.
  - Spec: “Safe retries and idempotent submissions, so that a repeated click never duplicates a hold, overtime decision, credit release or signed version.”

- **Adviser authorization checks only `placement.adviserId`.** New work-record and requirement review use cases do not recheck active program/term assignment. Revoked or reassigned scope does not end access while `placement.adviserId` still matches. `listSharedMoaCoverages` is not filter-scoped by program or term.
  - Spec: “Only my program and term scope to be checked on each read, count, export and mutation, so that revoked or reassigned access ends immediately.”

- **WAR overview and detail compute credited minutes separately.** `readStudentWarOverview` and `readStudentWarWeek` set `creditedMinutes` from raw approved rendered minutes when the report is approved. This ignores initial clearance, overtime authorization and the ceiling.
  - Ticket #158: “Reconcile Student, Adviser and representative figures for the same placement.”

- **Representative read exposes more than the approved summary.** `readPlacementWorkSummary` permits `company_representative` and returns the full `WorkPlacementContext` including `studentEmail`, internal IDs and the full credit object. The representative page also omits `positionTitle`, `semesterEndDate` and target from its columns.
  - Ticket #158: “Provide an authorized read-only internal representative summary for confirmed internal interns with name, program, role, branch, adviser, official start, semester end reference, target, credited and remaining hours and status.”

- **Overtime list drops decision details.** `mapOvertime` hard-codes `decisionReason: null`, `decidedByName: null` and `documentFileName: null`. The stored denial reason is returned once from `decideOvertimeAuthorization` but lost on every list and reload.
  - Ticket #157: “Let the student submit the signed letter and the Adviser approve or deny it once.”

- **Batch review is not atomic and skips the printed-total check.** `decideWarBatch` loops `decideWar` calls in separate transactions. A later failure leaves earlier decisions committed. It also has no `recordedMinutes` input, so batch approval cannot detect a wrong printed total.
  - Ticket #156: “Return only discrepant reports, preserve valid decisions and corrections, and keep submitted records locked while under review.”
  - Spec: “A wrong printed total is flagged, never overridden.”

- **Reopen is narrower than specified and not exposed in the new queue UI.** `reopenWarTx` only accepts `approved` reports, not `submitted` reports. Its notice always computes week number 1 from `weekStartDate` against itself. The new `/adviser/war` page defines no reopen form.
  - Spec: “I want to reopen a submitted WAR before completion and require a fresh signature only for material changes.”
  - Ticket #156: “Preserve prior verified work and corrections without double counting.”

- **Hold release uses the hold-creation notice.** Releasing a hold sends `student_placement_hold` with subject “Your placement has a formal hold” and body “A formal hold covers `<startsOn>` to released”.
  - Spec: “Add formal placement holds with start date, optional end date, source, reason, reviewer and release fields.”

- **Schema links are incomplete.** The migration adds no foreign keys for `placement_moa_coverages.document_id`, `covered_program_id`, `verified_by_id`, `placement_holds.created_by_id` / `released_by_id`, or `overtime_authorizations.student_id` / `document_id` / `decided_by_id`. There is also no company or shared-agreement table link on coverage.
  - Spec: “Add a notarized coverage record linked to a company, optional shared agreement reference, placement, program and supporting file.”
  - Spec: “Add a signed overtime authorization record linked to placement, student, uploaded signed letter…”

- **Sunday-to-Saturday consistency is incomplete.** Journal copy links still compute a Monday week start in `apps/web/src/lib/features/student/work/journal/helpers.ts`. For Sunday entries this points to the previous week after `normalizeWarWeek` snaps the Monday back to Sunday.
  - Ticket #154: “Use Sunday-to-Saturday reporting weeks and Philippine calendar days consistently across time records, WAR drafts, print views and summaries.”

**Summary:** Standards has 10 documented-standard violations plus 6 baseline smell groups; worst issue is MOA coverage trusting an arbitrary file slug (security boundary). Spec has 34 findings: 9 missing or partial requirements, 4 scope-creep items and 21 wrong-behaviour findings; worst issue is active placements without coverage bypassing MOA recording rules and credit eligibility.
