# Catalyst Schema — Final Review (56 tables)

Final review of the consolidated Catalyst schema after all consolidations,
audits, and renames. Method: structured parse of `catalyst.dbml` (authoritative
designed schema) cross-checked against the live Neon database catalog:
FK-index coverage, index redundancy, relationship integrity, enum coverage,
slug/timestamp conventions, naming, designed↔live parity, and the PostgreSQL-only
constraints documented in the DBML header.

**Regeneration note (A/B/C decision pass):** `catalyst.dbml` was amended
per the requirements-discussion decisions (enum pruning/additions, jobs
table, institution roots, one-active-term guard, quota/example updates).
Counts below are recomputed from the amended DBML. **Live Neon parity is
pending migration** — the new table/enum/column changes are designed-schema
only until applied to the live catalog (see Parity). Historical sections
(metadata pass) describing the pre-amendment state are retained as history
where they do not conflict with the Inventory/Appendix.

## Inventory

| Metric | Value |
| --- | --- |
| Tables | 56 (7 TableGroups, every table in exactly one group) |
| Enums | 48 (all used by ≥1 column, 0 orphans; EmailStatus removed, JobType/JobStatus added) |
| Relationships | 163 (83 required many-to-one, 76 nullable, 4 one-to-one) |
| Indexes (designed) | 160 named index declarations in DBML `indexes` blocks (column PK/unique constraints additional) |
| Diagnostics (@dbml/parse) | 0 |
| Designed ↔ live parity | **Pending migration** — DBML amended (jobs table, enum changes, institution roots, notifications email columns removed); live catalog not yet migrated |

## Per-table review (purpose from table notes)

### identity_auth (9)

- `users` — Better Auth `user` core table (modelName: "users", snake_case field mapping) + admin & two-factor plugin fields + Catalyst additionalFields
- `student_profiles` — Student-only extension of users (role = student)
- `staff_profiles` — Staff-only extension of users for adviser/company_manager accounts
- `sessions` — Better Auth `session` core table (modelName: "sessions")
- `accounts` — Better Auth `account` core table (modelName: "accounts"): one row per authentication method linked to a user
- `verifications` — Better Auth `verification` core table (modelName: "verifications")
- `two_factors` — Better Auth two-factor plugin table (modelName: "two_factors")
- `rate_limits` — Better Auth `rateLimit` core table (modelName: "rate_limits"), used with rateLimit.storage="database" so counters are shared across serverless inst...
- `files` — Every retrieval is authorized server-side

### academics_skills (8)

- `institutions` — School/institution owning the programs (from live schema; consolidation addition)
- `academic_terms`
- `programs` — Seeded with the 13 programs in the requirements (BSA, BSAIS, BSAT, BSBA, BSCE, BSCRIM, BAEL, BSHM, BSIS, BSPSYCH, BEEd, BSEd, BPEd)
- `sections`
- `enrollments` — Current enrollment drives Adviser scope, requirement applicability and announcement targeting
- `adviser_assignments` — Scoped RBAC root
- `skills`
- `student_skills` — Self-editable by student

### companies_employers (6)

- `companies` — Student-submitted rows are verification PROPOSALS; students cannot edit verified records
- `company_representatives` — History preserved across representative replacement
- `company_documents` — Unapproved uploads never replace verified documents (see company_change_requests)
- `company_verification_reviews` — Append-only verification history (approval, rejection, revision, suspension, reactivation, re-verification)
- `employer_claims` — Never auto-link by company name/email
- `company_change_requests` — Employer protected identity/company changes route to Company Manager; current values stay in force while pending

### postings_recruitment (7)

- `postings` — Company Manager approval required before publish; material changes to approved postings are re-reviewed
- `posting_programs` — Compatible programs (internal junction, no slug)
- `posting_skills` — Internal junction, no slug
- `applications` — Multiple applications/offers allowed; no duplicate ONGOING application per student+posting (partial index)
- `offers` — Acceptance creates the placements row (source=internal) in the same transaction as capacity + eligibility checks and closing competing applications...
- `student_bookmarks` — Internal junction, no slug
- `student_saved_searches` — Saved posting-search criteria of a student for quick re-running

### placements (4)

- `external_placement_requests` — FIRST-CLASS placement path: no synthetic application/posting/employer account is fabricated
- `placements` — ONE ongoing placement per student across both pathways (partial unique index in header)
- `placement_change_requests` — Cancellation ends a placement before deployment; termination ends an active one
- `company_complaints` — Discussed via communication_threads (subject_type=company_complaint)

### documents_journals_hours (7)

- `requirements` — Configured by academic scope + stage, never hardcoded
- `requirement_templates` — Template version history; downloads always authorized + logged
- `document_submissions` — One logical submission per placement+requirement; resubmissions append document_submission_versions
- `document_submission_versions` — Approved versions cannot be silently replaced; revisions create a new version for re-review
- `daily_journals` — Personal notes of the student only — never submitted
- `time_records` — No future attendance, no overlap with approved records (exclusion constraint in header), must fall inside the authorized internship period; daily l...
- `weekly_reports` — Compiled journals = daily_journals with journal_date in [week_start_date, week_end_date] (derived, no junction table)

### announcements_comms_governance (15)

- `announcements` — Students see announcements matching their current enrollment; expired ones leave active views
- `announcement_files` — Attachments of an announcement; file metadata lives in files
- `account_correction_requests` — Student/adviser/company-manager identity corrections route to Admin; employer identity changes route via company_change_requests to Company Manager...
- `privacy_requests` — RA 10173 data-subject rights workflow; soft deletion does not replace lawful erasure
- `communication_threads` — Contextual communication attached to a business record
- `thread_participants` — Internal junction (no slug)
- `thread_messages` — Append-only: authorship/timestamps preserved, no silent edits/deletes of review feedback
- `thread_message_files` — Attachments of a thread message; file metadata lives in files
- `notifications` — In-app notification per recipient (no delivery state)
- `jobs` — Durable deferred-work queue (outbox): email_notification jobs reference notifications; also file_scan/export_generation/storage_reconciliation/retention_purge; idempotency_key unique, lease-claimed, at-least-once
- `policy_documents` — No bypass: nobody may accept on behalf of another user
- `policy_acceptances` — Legal record: user + BOTH versions + timestamp
- `audit_logs` — APPEND-ONLY: no application role may UPDATE/DELETE
- `system_settings` — Admin-governed file restrictions, notification and retention policy config
- `feature_flags` — Admin-managed feature on/off switches (v1: global only — per-role/percentage targeting is app-side if ever needed)

## Indexes

- **FK coverage complete:** every one of the 163 FK columns is either the first
  column of an index or a UNIQUE column — on both datasets (79 were missing at
  first audit; reverse junction lookups were also indexed). No duplicate,
  prefix-redundant, or index-on-unique-column waste.
- All 160 named index declarations are named (`idx_*`/`uq_*`/adopted live names).
- Live-only indexes (not expressible in DBML, documented in the DBML header and
  **applied to live Postgres**): `uq_one_ongoing_placement`,
  `uq_one_ongoing_application`, `uq_one_ongoing_external`, `uq_one_live_offer`,
  `uq_active_adviser_assignment` (NULLS NOT DISTINCT), `uq_one_active_admin`
  (per institution), `uq_one_active_term` (per institution),
  `uq_current_requirement` (NULLS NOT DISTINCT), plus the `time_records`
  EXCLUDE overlap constraint (btree_gist). Two were functionally tested
  (duplicate active admin and duplicate current requirement rejected).
- Caveat: db2dbml emits 4 of the partial indexes stripped of their predicates
  (and mis-emits the EXCLUDE as an index) in `catalyst-from-db.dbml`, and omits
  the other 3. The DBML header + live catalog are authoritative for these.

## Relationships

- onDelete: restrict 89, set null 50, cascade 24, unspecified 0.
- Remaining cascades are all junction links or owned children (deleting the
  parent should take its link/version rows): sessions.user_id->users, accounts.user_id->users, two_factors.user_id->users, student_skills.student_id->users, student_skills.skill_id->skills, student_bookmarks.student_id->users, student_bookmarks.posting_id->postings, student_saved_searches.student_id->users, company_representatives.company_id->companies, company_documents.company_id->companies, company_change_requests.company_id->companies, posting_programs.posting_id->postings, posting_programs.program_id->programs, posting_skills.posting_id->postings, posting_skills.skill_id->skills, offers.application_id->applications, requirement_templates.requirement_id->requirements, document_submission_versions.submission_id->document_submissions, announcement_files.announcement_id->announcements, thread_participants.thread_id->communication_threads, thread_participants.user_id->users, thread_messages.thread_id->communication_threads, thread_message_files.message_id->thread_messages, notifications.recipient_id->users.
  History/audit tables that previously cascaded (`company_verification_reviews`,
  `document_submissions`, `time_records`, `weekly_reports`, `daily_journals`,
  `evaluations` — since dropped, `placement_requests`→`placement_change_requests`)
  are now **restrict**.
- One-to-one (4): `student_profiles.user_id`, `staff_profiles.user_id`,
  `placements.application_id`, `placements.external_request_id` — all UNIQUE,
  nullability consistent with the operator. `offers.application_id` is
  many-to-one (successive offers over time; one live offer via partial
  index) and `companies.employer_user_id` is many-to-one scoped per
  institution by composite UNIQUE `(institution_id, employer_user_id)`.
- Only orphan table: `verifications` (Better Auth, keyed by `identifier`) — by design.
- Only no-FK `*_id` columns are the 3 documented polymorphic ones
  (`audit_logs.entity_id`, `communication_threads.subject_id`,
  `notifications.subject_id`), backend-validated.
- Self-references: `users.archived_by_id`, `time_records.revision_of_id`.

## Enums (48)

- **`inactive` is retained on only 5 enums** where pause is a distinct
  reversible state: Program, Enrollment, Company, Posting, Placement.
  Pruned from User, Term, Section, AdviserAssignment, Representative,
  Requirement, Announcement, Thread (their neighbours — deactivated,
  closed, archived, revoked, replaced — tell the story).
- **Workflow statuses** intentionally have no `inactive` (journal, scan,
  submissions incl. `needs_revision`, offers, applications incl. resting
  `offer_declined`/`expired`, complaints, privacy, time records, weekly
  reports, claims, protected changes, placement requests, external
  placements, company documents). Email delivery lifecycle now lives in
  `JobStatus` on the jobs table.
- Created during audit fixes: `ThreadSubjectType`, `CompanySource`,
  `CompanyDocumentType`, `VerificationDecision`, `PlacementSource`,
  `PostingSkillType`, `ParticipantRole` — no closed value lists remain in varchar
  notes except `accounts.provider_id` (open Better Auth provider set, intentional).
- Later adjustments: `needs_revision` added to DocumentSubmission/TimeRecord/
  WeeklyReport statuses; `employer_claim` + `posting` + `weekly_report`
  added to `ThreadSubjectType`; `company_suspension` + `weekly_report_review`
  added to `NotificationType`; `not_required_verified_company` renamed to
  `not_required`; `admin_created` removed from `CompanySource` (no v6 basis
  — exactly the documented pair remains). Decision pass: `offer_accepted`/
  `offer_declined` **restored** to `ApplicationStatus` as mirrors of the
  current offer outcome (resting states; re-offer flips back to `offered`),
  reversing the earlier drop; `EmailStatus` removed (jobs own delivery).
- Single-value/binary enums kept deliberately: `WorkArrangement` (onsite-only,
  must display in UI), `PolicyType`, `FileVisibility`, `JournalStatus`,
  `PlacementSource`, `PostingSkillType`, `JobStatus`, `ScanStatus` (phase-2 AV).
- Deliberately varchar (open sets/snapshots/free text): audit snapshots
  (`actor_role`, `previous/new_status`, `action`, `entity_type`), `mime_type`,
  `users.gender`, `notifications.subject_type`, reason texts,
  `requirements.allowed_file_formats` (CSV config), BA `provider_id`/`scope`.
- Optional future values (non-blocking): unscannable/error for ScanStatus
  when AV lands in phase 2.
- `ProtectedChangeStatus` is the only enum shared by two tables (both
  protected-change request tables) — intentional.

## Naming

- Uniform: plural snake_case heads with singular modifiers
  (`company_documents`, `posting_skills`, `thread_message_files`,
  `announcement_files`, `student_saved_searches`). Zero singular table names.
  `adviser` is the sole spelling across schema and app.
- Applied renames: `placement_requests` → `placement_change_requests`
  (was misleading vs `external_placement_requests`), `terms` → `academic_terms`
  (ambiguity with legal Terms and Conditions), `submission_versions` →
  `document_submission_versions` (parent-prefix consistency). Live constraints,
  indexes, and sequences renamed to match.
- BA core names (`users`, `sessions`, `accounts`, `verifications`, `two_factors`,
  `rate_limits`) are fixed by Better Auth model mapping.

## Slugs, timestamps, concurrency, resiliency

- Every `slug` present is `NOT NULL UNIQUE`. No-slug tables (19) are all
  justified: BA internals (`sessions`, `accounts`, `verifications`, `two_factors`,
  `rate_limits`), 1:1 extensions reached via the user's slug
  (`student_profiles`), internal worker records (`jobs`), junctions (`posting_programs`, `posting_skills`,
  `student_skills`, `student_bookmarks`, `thread_participants`,
  `announcement_files`, `thread_message_files`), append-only/child rows
  (`audit_logs`, `policy_acceptances`), key-addressed config
  (`system_settings`, `feature_flags`), and owned internal lists
  (`student_saved_searches`).
- `archived_at` soft-delete on exactly the 11 master-data tables (users,
  institutions, academic_terms, programs, sections, skills, companies,
  postings, requirements, announcements, policy_documents); workflow
  tables use status lifecycles. Adviser assignments end by revocation and
  requirement templates by supersession — neither is archived.
- `created_at` everywhere except `thread_participants` (has `joined_at`) and
  `rate_limits` (BA design: `last_request` epoch-ms window anchor, no timestamps).
- Optimistic locking: `record_version` on `companies`, `postings`,
  `applications` (CAS on edits/transitions), snapshot semantics on the two
  protected-change request tables.
- Email resiliency (on `jobs`): `attempts`, `next_attempt_at` (backoff
  scheduling), `lease_expires_at` (worker claim/lease recovery, JOB-03),
  `idempotency_key` UNIQUE. Notifications carry no delivery state.
- Rate limiting: BA database-backed `rate_limits` (per-IP auth endpoints,
  shared persistent state) + `system_settings` policy keys (auth windows,
  sign-in rule tuned for school NAT, resend cooldowns, upload quota,
  pagination bounds, worker batch/backoff/max-attempts, provider timeout,
  uploads/email kill switches). App-endpoint enforcement is middleware work
  in the app repo; the storage/policy layer is complete here.
- `feature_flags` table: typed boolean admin switches (default off), distinct
  from numeric `system_settings` config and kill switches.

## Views (25, canonical in `views.sql`, applied to live Neon)

Read-only derived views — not tables, so they appear in neither DBML file
(same live-only category as the header partial indexes). Each carries a
`COMMENT ON VIEW` in Postgres. Queried server-side only, after scoped RBAC;
internal ids/slugs inside views follow the same exposure rules as tables.
Smoke-tested transactionally (availability remaining_slots, compliance
missing/submitted counts, official-minutes derivation, scope-union advisees,
placement approval progress, overdue matrix, pipeline funnel, enrollment
buckets) and rolled back — live tables unchanged.

Operational queues:

- `vw_company_verification_queue` — companies `pending_verification` (oldest
  first) with submitter/employer names, document and active-representative counts.
- `vw_posting_review_queue` — postings `pending_review`/`needs_revision` with
  company, creator, reviewer, slots, deadline.
- `vw_document_review_queue` — submissions `submitted`/`under_review`/
  `needs_revision` with student number, placement/company, requirement,
  current version number/count.
- `vw_thread_inbox` — `open` threads with participant/message counts and last
  message time (per-user unread stays app-side via `last_read_at`).
- `vw_email_due_notifications` — the email worker's worklist: due `email_notification` jobs (pending/retry, backoff elapsed, no unexpired lease) joined to their notifications; attempts cap remains settings-driven in the worker.
  `email_next_attempt_at` elapsed or NULL, no unexpired lease; attempts cap
  remains settings-driven in the worker.
- `vw_employer_claims_queue` — claims `pending`/`needs_revision` with claimant,
  company, reviewer, and proof-of-authority file slug.
- `vw_expiring_offers_queue` — `pending` offers expiring within 7 days or overdue.
- `vw_placement_approval_queue` — `pending_deployment`/`pending_completion_review`
  placements with approved-vs-total current requirement counts.
- `vw_external_placement_review_queue` — external requests `submitted`/
  `under_review`/`needs_revision` with company-review outcome and reviewers.
- `vw_time_record_review_queue` — time records `submitted`/`needs_revision`
  with rendered/break minutes and journal presence.
- `vw_complaints_queue` — company complaints `submitted`/`under_investigation`.
- `vw_weekly_report_review_queue` — weekly reports `submitted`/`needs_revision`
  with `reviewed_at`/feedback; report body excluded from the list view.

Student discovery:

- `vw_posting_availability` — `published` postings: `remaining_slots =
  available_slots − ongoing placements − live (pending, unexpired) offers`,
  plus ongoing-application count. Display/derived only — capacity is still
  enforced transactionally on offer acceptance.
- `vw_verified_company_directory` — `verified` non-archived companies with
  public-safe columns only (no registration number, no internal user ids).

Dashboards & roster:

- `vw_placement_compliance` — placement × current active requirement matrix
  (`missing` when no submission row exists). Scope matching (NULL term/
  program/year/section) is app-side by design; the view exposes the raw matrix.
- `vw_placement_hours_summary` — official minutes = `carry_over_minutes` +
  approved `time_records.rendered_minutes` (never a stored total), with
  under-review minutes, approved record counts, and approved weekly-report count.
- `vw_current_placement_roster` — the five ongoing placement statuses (incl. paused `inactive`) with
  student number, program/section, company, position, accountable adviser.
- `vw_adviser_advisees` — enrolled students matched into each adviser's active
  scope union (NULL scope fields = wide), deduplicated.
- `vw_program_enrollment_summary` — enrolled headcount per term × program ×
  year × section (NULL section row = enrolled-but-unsectioned bucket).
- `vw_application_pipeline` — per-posting funnel: counts per application status
  plus offer pending/accepted/declined (statuses kept distinct by design).
- `vw_overdue_requirements` — from the compliance matrix: deadline passed and
  not `approved`, on ongoing placements only.
- `vw_unread_notification_summary` — per-recipient total/unread counters and
  oldest-unread timestamp (badge counts; app reads the caller's own row).

Admin & governance:

- `vw_user_admin_roster` — non-archived users with role/status/security flags;
  protected identity fields and credential material deliberately excluded.
- `vw_privacy_requests_queue` — privacy requests `pending`/`under_review`
  (admin/privacy-personnel only; descriptions can be sensitive).
- `vw_account_correction_queue` — identity/email corrections `pending`/
  `under_review` with proposed_changes + evidence slug (Admin only).

### View audit (25 views)

- **Correctness — enum literals:** every snake_case literal in every view body
  validated against its per-view enum set (parsed from `catalyst.dbml`):
  **0 invalid** (this check exists because an early draft used a non-existent
  `under_review` for TimeRecordStatus — caught at apply time, fixed).
  Functional smoke tests cover counts/formulas for all queue, availability,
  compliance, hours, roster, advisees/enrollment, approval, overdue,
  pipeline, weekly-review, correction-queue, and unread-counter views.
- **Structure:** uniform `vw_` prefix, 0 duplicates, 0 `SELECT *` (explicit
  columns everywhere), deterministic `ORDER BY` on queues. Single documented
  view-on-view dependency: `vw_overdue_requirements` → `vw_placement_compliance`.
- **Coverage by subsystem:** identity_auth → user roster; academics → enrollment
  summary + advisees; companies → verification queue, claims queue, directory;
  recruitment → posting queue, availability, pipeline, expiring offers;
  placements → roster, approval queue, external queue, complaints queue;
  documents/hours → compliance, overdue, hours, document queue, time-record
  queue, weekly-report queue; comms/governance → thread inbox, email due,
  privacy queue, account-correction queue, unread summary.
- **Security/exposure:** no password/secret/token columns in any view.
  Email-bearing views (`vw_email_due_notifications`, `vw_employer_claims_queue`,
  `vw_privacy_requests_queue`, `vw_user_admin_roster`, directory contact email)
  are worker/admin/manager-audience only. Internal ids appear as join keys
  (placement/requirement/submission/term/program/section, advisee user ids, and
  `vw_thread_inbox.subject_id` — the polymorphic internal id must never be
  forwarded to clients; slugs already on those rows are the client-safe handle).
  Grants verified: `relacl` is NULL on all 25 views (owner-only, no PUBLIC or
  role grants). Views run with owner rights (`security_invoker` unset) — safe
  with the single server-side app role + RBAC-before-query pattern; if row-level
  security is ever added, recreate with `security_invoker = true`.
- **Performance:** EXPLAIN plans are sane (nested loops over FK indexes);
  most queue filters are status-only and have no leading status index
  (FK indexes lead with FK columns, status is second) — acceptable at school
  scale, revisit if queues grow. Optional, not yet applied:
  `postings(status, created_at)`, `document_submissions(status, submitted_at)`,
  `communication_threads(status, updated_at)`, partial
  `notifications(email_next_attempt_at) WHERE email_status IN ('pending','failed')`,
  `placements(status, confirmed_at)`, `employer_claims(status, created_at)`,
  `external_placement_requests(status, submitted_at)`,
  `time_records(status, submitted_at)`, `privacy_requests(status, created_at)`.
  (`offers(status, expires_at)` already exists and serves the expiry queue.)
- **Backlog cleared:** `vw_weekly_report_review_queue`,
  `vw_account_correction_queue`, and `vw_unread_notification_summary` were
  added in the backlog pass (25 views total) and re-audited (enum literals
  0 invalid, smoke-tested). Unsectioned students remain visible as the
  NULL-section bucket in `vw_program_enrollment_summary`.

## Metadata completion pass (post-audit additions)

Applied to `catalyst.dbml` + live Neon (backup
`/tmp/neondb-backup-before-metadata.sql`); designed↔live parity re-verified
(55 tables, 157 refs, 0 field diffs):

- `weekly_reports.reviewed_at` — parity with `time_records`/`document_submissions`.
- `updated_at` added to `skills`, `company_representatives`, `company_documents`,
  `thread_participants` (last_read_at mutates), `policy_documents`.
  (`rate_limits` intentionally has none — BA window anchor is `last_request`.)
- `policy_acceptances.ip_address` + `user_agent` — consent evidence.
- `created_by_id` (restrict) + `updated_by_id` (set null) on master/admin tables:
  `institutions`, `academic_terms`, `programs`, `sections`, `skills`,
  `policy_documents`; plus `requirements.updated_by_id` (created_by existed).
  Nullable so seeded/legacy rows stay valid; `audit_logs` remains the full
  edit-history record.
- Archive trio (`archived_at`/`archived_by_id`/`archive_reason`) added to
  `institutions`, `skills`, `policy_documents` — archivable masters now uniform
  (8 → 11 tables).
- `daily_journals.deleted_by_id` (set null) alongside `deleted_at`.
- All 17 new FK columns indexed (`idx_<table>_<column>`); column comments synced.
- Still deliberate: no `sort_order`, no `external_ref`, no structured address,
  no per-user locale/timezone, feature flags global-only (v1). Revisit only
  if SIS integration or curated UI ordering becomes a requirement.

## Parity & known caveats

1. **Designed ↔ live parity is pending migration** for the amended DBML
   (56 tables, 48 enums, 163 refs): the jobs table, new/removed enum
   values, institution roots, `notifications` email-column removal, and
   index changes above are designed-schema only until a migration applies
   them to the live catalog. Live additionally carries the 9 header
   constraints (see Indexes) and the 25 views (see Views) that DBML cannot
   express; `catalyst-from-db.dbml` therefore shows neither —
   header/`views.sql` + live catalog are authoritative for both.
2. **App repo sync pending (catalyst-v2):** Prisma schema must map the
   finalized names — including tables added after consolidation
   (`rate_limits`, `feature_flags`, `jobs`, `student_saved_searches`,
   `announcement_files`, `thread_message_files`) and the three renames
   (`academic_terms`, `placement_change_requests`,
   `document_submission_versions`) — plus BA `rateLimit` config pointing at
   the database storage, and `IF NOT EXISTS` guards if migrations re-declare
   the 8 header constraints.
3. **Offers multiplicity (resolved):** `offers.application_id` is
   many-to-one — successive offers per application are preserved (declined/
   expired offer rows are history), and `uq_one_live_offer` (partial,
   `status='pending'`) is the sole guard. The application mirrors its
   current offer outcome (`offer_accepted`/`offer_declined`/`expired`
   resting states). An earlier draft of this audit incorrectly described
   the FK as UNIQUE (1:1); do not reintroduce that constraint.
4. **Implementation-side items (schema-ready, not schema):** BA rate-limit
   config + proxy IP headers, upload-quota/pagination middleware, email
   dispatcher worker + purge/cron jobs, storage adapter with presigned URLs.
5. **Ops gates:** AV scanning provider (phase 2), independent backups +
   restore drills, monitoring/quota alerts, provider eligibility/cost
   verification, privacy approval — per Catalyst-Non-Functional-Requirements-v2.

## Appendix — per-table statistics (regenerated)

Out = outgoing FKs, In = incoming refs, IX = named index declarations in
the table's DBML `indexes` block. Slug/archived_at/record_version mark
column presence in the amended DBML (56 tables).

| Table | Group | Out | In | IX | Slug | archived_at | OCC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `academic_terms` | academics_skills | 4 | 5 | 3 | slug | archived_at | |
| `account_correction_requests` | announcements_comms_governance | 4 | 0 | 4 | slug | — | record_version |
| `accounts` | identity_auth | 1 | 0 | 1 | — | — | |
| `adviser_assignments` | academics_skills | 5 | 0 | 5 | slug | — | |
| `announcement_files` | announcements_comms_governance | 2 | 0 | 1 | — | — | |
| `announcements` | announcements_comms_governance | 5 | 1 | 6 | slug | archived_at | |
| `applications` | postings_recruitment | 5 | 2 | 5 | slug | — | record_version |
| `audit_logs` | announcements_comms_governance | 1 | 0 | 3 | — | — | |
| `communication_threads` | announcements_comms_governance | 1 | 2 | 2 | slug | — | |
| `companies` | companies_employers | 7 | 10 | 8 | slug | archived_at | record_version |
| `company_change_requests` | companies_employers | 4 | 0 | 4 | slug | — | record_version |
| `company_complaints` | placements | 4 | 0 | 5 | slug | — | |
| `company_documents` | companies_employers | 2 | 0 | 2 | slug | — | |
| `company_representatives` | companies_employers | 2 | 0 | 2 | slug | — | |
| `company_verification_reviews` | companies_employers | 2 | 0 | 2 | slug | — | |
| `daily_journals` | documents_journals_hours | 3 | 1 | 2 | slug | — | |
| `document_submission_versions` | documents_journals_hours | 3 | 1 | 2 | slug | — | |
| `document_submissions` | documents_journals_hours | 5 | 1 | 6 | slug | — | |
| `employer_claims` | companies_employers | 4 | 0 | 4 | slug | — | |
| `enrollments` | academics_skills | 4 | 3 | 3 | slug | — | |
| `external_placement_requests` | placements | 6 | 1 | 6 | slug | — | |
| `feature_flags` | announcements_comms_governance | 1 | 0 | 1 | — | — | |
| `files` | identity_auth | 1 | 14 | 1 | slug | — | |
| `institutions` | academics_skills | 3 | 4 | 3 | slug | archived_at | |
| `jobs` | announcements_comms_governance | 0 | 0 | 3 | — | — | |
| `notifications` | announcements_comms_governance | 1 | 0 | 1 | slug | — | |
| `offers` | postings_recruitment | 2 | 0 | 3 | slug | — | |
| `placement_change_requests` | placements | 4 | 0 | 4 | slug | — | |
| `placements` | placements | 9 | 7 | 7 | slug | — | |
| `policy_acceptances` | announcements_comms_governance | 3 | 0 | 2 | — | — | |
| `policy_documents` | announcements_comms_governance | 3 | 3 | 3 | slug | archived_at | |
| `posting_programs` | postings_recruitment | 2 | 0 | 1 | — | — | |
| `posting_skills` | postings_recruitment | 2 | 0 | 1 | — | — | |
| `postings` | postings_recruitment | 4 | 5 | 5 | slug | archived_at | record_version |
| `privacy_requests` | announcements_comms_governance | 2 | 0 | 2 | slug | — | |
| `programs` | academics_skills | 4 | 7 | 3 | slug | archived_at | |
| `rate_limits` | identity_auth | 0 | 0 | 1 | — | — | |
| `requirement_templates` | documents_journals_hours | 3 | 0 | 2 | slug | — | |
| `requirements` | documents_journals_hours | 6 | 2 | 7 | slug | archived_at | |
| `sections` | academics_skills | 5 | 5 | 4 | slug | archived_at | |
| `sessions` | identity_auth | 2 | 0 | 2 | — | — | |
| `skills` | academics_skills | 3 | 2 | 3 | slug | archived_at | |
| `staff_profiles` | identity_auth | 1 | 0 | 0 | slug | — | |
| `student_bookmarks` | postings_recruitment | 2 | 0 | 1 | — | — | |
| `student_profiles` | identity_auth | 2 | 0 | 1 | — | — | |
| `student_saved_searches` | postings_recruitment | 1 | 0 | 1 | — | — | |
| `student_skills` | academics_skills | 2 | 0 | 1 | — | — | |
| `system_settings` | announcements_comms_governance | 1 | 0 | 1 | — | — | |
| `thread_message_files` | announcements_comms_governance | 2 | 0 | 1 | — | — | |
| `thread_messages` | announcements_comms_governance | 2 | 1 | 2 | slug | — | |
| `thread_participants` | announcements_comms_governance | 2 | 0 | 1 | — | — | |
| `time_records` | documents_journals_hours | 6 | 1 | 6 | slug | — | |
| `two_factors` | identity_auth | 1 | 0 | 2 | — | — | |
| `users` | identity_auth | 3 | 85 | 4 | slug | archived_at | |
| `verifications` | identity_auth | 0 | 0 | 1 | — | — | |
| `weekly_reports` | documents_journals_hours | 4 | 0 | 3 | slug | — | |
