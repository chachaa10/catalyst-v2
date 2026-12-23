# Catalyst implementation checklist

Track delivery against the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) and [approved decisions](docs/specification/DECISION_REGISTER.md). The first level contains phases. The second contains verifiable work packages. IDs stay stable for issue and pull request references.

Unchecked means the full package still needs verification against the current baseline. See [project status](PROJECT_STATUS.md) for existing coverage. Check a package after its acceptance checks pass and link the evidence on that line. Check a phase when all its packages pass. Record blockers beside the affected item. Include access checks, error states, audit events, notifications and accessibility in the work that introduces them.

- [ ] **1. Identity and permission boundaries** — [Domain model](docs/specification/DOMAIN_MODEL.md) · [Permissions](docs/specification/ROLE_PERMISSIONS.md)
  - [ ] **1.1** Inventory legacy roles, grants, routes, invitations and historical authors. Resolve ambiguous accounts before migration. [Inventory](docs/plans/legacy-identity-inventory.md) and [read-only preflight](packages/db/scripts/preflight-identity.sql). Reconcile populated records before cutover. Outstanding: institution resolution on a suspended populated copy before live cutover.
  - [x] **1.2** Migrate employer to Company Representative and company manager to Company Auditor. Verify record counts, ownership and rollback using synthetic data. [Migration and rollback rehearsal](packages/db/scripts/rehearse-identity.sql).
  - [x] **1.3** Align session claims, server actions, navigation, deep links, fixtures and email links with the five roles. Reject stale access. [Route checks](apps/web/src/lib/server/test/role-guard.test.ts) and [boundary integration](apps/web/test/integration/identity-access-boundaries.integration.test.ts). Stored notice links and delivered email use current role paths.
  - [x] **1.4** Provision one Admin. Verify one role per account, protected handover, self-deactivation guards and the absence of Admin invitations. [Provisioning and handover](apps/web/test/integration/deployment-admin.integration.test.ts).
  - [x] **1.5** Remove individual Admin placement access, termination actions, dedicated Reports and privacy intake routes. Test direct requests and preserve shared records. [Placement boundary](apps/web/test/integration/placements-lifecycle.integration.test.ts), [route boundary](apps/web/test/integration/identity-access-boundaries.integration.test.ts) and [direct request checks](apps/web/test/e2e/admin-operations.e2e.spec.ts). Retired URLs and exports return 404 while shared records stay intact.
- [x] **2. Accounts and delivery** — Requires 1 · [Notifications](docs/specification/NOTIFICATION_RULES.md)
  - [x] **2.1** Implement student and staff activation with three-day links from dispatch, permanent password setup and no initial temporary password. Verify representative self-registration. [Activation](apps/web/test/integration/identity-organizations.integration.test.ts), [activation and registration integration](apps/web/test/integration/activation-onboarding.integration.test.ts), [activation browser flow](apps/web/test/e2e/activation.e2e.spec.ts) and [representative self-registration](apps/web/test/e2e/company-rep-signup.e2e.spec.ts). Three-day links, permanent passwords and end-to-end self-registration verified.
  - [x] **2.2** Require Admin TOTP and email OTP for other roles. Test sign-in, session revocation, recovery codes, assisted recovery and reauthentication. [MFA integration](apps/web/test/integration/mfa.integration.test.ts), [MFA browser flow](apps/web/test/e2e/mfa.e2e.spec.ts), [assisted recovery](apps/web/test/integration/assisted-recovery.integration.test.ts) and [session enforcement](apps/web/src/hooks.server.ts). Mandatory second factors, recovery codes, revocation and reauthentication verified.
  - [x] **2.3** Verify policy gates and student onboarding. Collect missing birthday and gender once, require phone and protect later identity changes. [Onboarding](apps/web/test/e2e/student-onboarding.e2e.spec.ts), [protected fields](apps/web/src/lib/server/test/student-onboarding.integration.test.ts), [policy and onboarding integration](apps/web/test/integration/activation-onboarding.integration.test.ts) and [stale policy tokens](apps/web/src/lib/server/test/terms-acceptance.integration.test.ts). Missing details, one-time collection, protected fields and stale policy acceptance verified.
  - [x] **2.4** Route corrections through the authorized reviewer. Test clarification, changed email verification, decisions, history and user notices. [Reviewer access](apps/web/test/integration/placements-reporting.integration.test.ts), [email ownership](apps/web/src/lib/correction-email.integration.test.ts), [reviewer routing](apps/web/src/lib/server/test/correction-routing.integration.test.ts) and [review UI](apps/web/test/component/correction-review.component.test.ts). Changed email requires single-use ownership verification before approval.
  - [x] **2.5** Deliver immediate and deferred invitations through a durable queue. Test priority, daily limits, provider pauses, restart, retry, correction and reissue without duplicate sends. [Dispatch and reissue](apps/web/test/integration/identity-organizations.integration.test.ts) and [queue priority, pause, restart and deduplication](apps/web/test/integration/invitation-queue.integration.test.ts).
  - [x] **2.6** Verify profile and account settings per role. Remove revoked access from sessions, attachments, exports and old links. [Profile and boundary checks](apps/web/test/integration/identity-access-boundaries.integration.test.ts) cover all five roles plus revoked file, session and export access.
- [ ] **3. Academic setup and enrollment** — Requires 1–2 · [Admin](docs/plans/admin-portal-wbs.md)
  - [ ] **3.1** Prepare programs, curricula, OJT courses, sections and academic terms including Mid Year. Test term copying, scheduled transitions and single-active-term overrides.
  - [ ] **3.2** Validate individual enrollment and atomic CSV/XLSX imports. Test templates, preview, section creation, duplicates, returning students and rejected batches.
  - [ ] **3.3** Assign one Adviser per program and term. Verify automatic inclusion of new sections and denial of overlapping or unrelated assignments.
  - [ ] **3.4** Validate and lock PEF threshold, required hours and applicable credit ceiling together before term start. Preserve justified overrides and original cohort values.
  - [ ] **3.5** Test missing coverage, Adviser handoff, deactivation, reactivation and continuing work across terms without losing decisions or credit.
- [ ] **4. Company eligibility** — Requires 1–2 · [Auditor](docs/plans/company-auditor-portal-wbs.md)
  - [ ] **4.1** Support company registration, branches, external host proposals and duplicate review. Verify an external host without a representative.
  - [ ] **4.2** Implement shared review queues, exclusive claims, evidence previews, corrections and combined legitimacy and authority decisions.
  - [ ] **4.3** Test company claims, protected changes and replacement. Preserve one-to-one representation and external placement confidentiality.
  - [ ] **4.4** Verify evidence renewals, restrictions, posting takedown, correction review and company archive eligibility independently of MOA coverage.
  - [ ] **4.5** Exercise Auditor reassignment, last-Auditor protection and vacancy handling. Preserve unfinished reviews, applications and current placements.
- [ ] **5. Recruitment and confirmation** — Requires 3–4 · [Representative](docs/plans/employer-portal-wbs.md) · [Student](docs/plans/student-portal-wbs.md)
  - [ ] **5.1** Publish draft and scheduled postings with multiple branches, immutable targets and allowance categories. Verify eligibility at publication.
  - [ ] **5.2** Align discovery, saved postings and applications on branch availability. Test both grace triggers, manual closure, extension and reopening.
  - [ ] **5.3** Deliver application drafts, document sharing, applicant review, status history, withdrawal and record-scoped conversations.
  - [ ] **5.4** Test interview scheduling, optional RSVP, attendance and rescheduling. Cancel upcoming interviews and reminders on vacancy while preserving applications.
  - [ ] **5.5** Verify offer deadlines, extensions, location consent, reissue and valid acceptances above target. Count confirmations only.
  - [ ] **5.6** Race internal acceptance against approved external confirmation. Create one placement, close competing paths and disclose only generic unavailability.
- [ ] **6. Deployment and work records** — Requires 5 · [Adviser](docs/plans/ojt-adviser-portal-wbs.md)
  - [ ] **6.1** Deliver forms, endorsement, school MOA review and linked notarized coverage. Test new starts versus ordinary expiry after a valid start.
  - [ ] **6.2** Check the five initial requirements under configured physical and digital modes. Permit recording with confirmed MOA while other items hold credit.
  - [ ] **6.3** Verify attendance intervals, Sunday–Saturday weeks, rest rules, private journals, Ledger output and signed WAR versions.
  - [ ] **6.4** Establish deployment from verified Week 1. Test individual and batch review, returns, corrections, formal holds and credit release exactly once.
  - [ ] **6.5** Split daily regular hours and overtime. Test signed authorization coverage, partial credit, preserved actuals and the applicable ceiling.
  - [ ] **6.6** Reconcile Student, Adviser and authorized internal representative summaries. Verify external isolation and continuing placement access after rollover.
- [ ] **7. Evaluation and completion** — Requires 6 · [Academic rules](docs/specification/BUSINESS_RULES.md)
  - [ ] **7.1** Unlock BSIS PEF at 430 official hours. Test the Adviser signature, physical evaluation, student scan, score recording and visibility.
  - [ ] **7.2** Verify physical certificate delivery by the student on both paths. Test certified hours below, at and above 486 without changing credit.
  - [ ] **7.3** Check Narrative requirements, signed DTR, company ID, photos, optional pre-check, revisions and final receipt.
  - [ ] **7.4** Recalculate corrected WAR totals across milestones. Preserve unlocked evidence and signatures while blocking premature completion.
  - [ ] **7.5** Require explicit Adviser completion. Verify the Narrative recording date, separate confirmation timestamp and permanent read-only history.
  - [ ] **7.6** Block graduation with incomplete required OJT. Test limited graduate access and deactivation six months after official graduation.
- [ ] **8. Operations and release verification** — Requires 2–7 · [Cross-role workflows](docs/specification/WORKFLOW_LIFECYCLES.md)
  - [ ] **8.1** Reconcile Enrolled, With Placement, Deployed and Completed counts by original cohort. Test action queues and prevent individual Admin progress drill-downs.
  - [ ] **8.2** Verify immediate and scheduled announcements, audience resolution, important email attempts, normal email preferences and Adviser-only questions.
  - [ ] **8.3** Test centralized Archive search, eligibility and restoration. Verify immutable audit history, authorized exports, permission matrix and report scope per role.
  - [ ] **8.4** Exercise System Health metrics, unavailable readings, delivery failures and one in-app alert per unresolved incident.
  - [ ] **8.5** Run targeted integration and browser scenarios across all five roles and both placement paths. Record accessibility, mobile, isolation and concurrency results.
  - [ ] **8.6** Rehearse deployment, migration rollback and backup recovery. Verify school-approved policies, privacy responsibilities, retention and program settings before real-data rollout.
  - [ ] **8.7** Record the tested revision, remaining gaps, evidence and release decision in [project status](PROJECT_STATUS.md).
