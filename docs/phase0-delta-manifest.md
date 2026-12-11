# Phase 0 — Delta Manifest: Canonical Target vs. Current Worktree

**Status:** Phase 0 inventory / synthesis — no schema changes yet
**Target repo (worktree):** `/home/chalex/projects/fix-database-schema-migrations` (HEAD `f593fef`)
**Canonical source repo:** `/home/chalex/projects/catalyst-design`
**Purpose:** Single manifest later phases sync to. Any implementation phase must diff its result against §1–§2 and close gaps in §3–§5; drift is a sync failure, not a judgment call.

**Phase legend used in gap tables**

| Phase | Meaning |
|---|---|
| 1 | ADR / migration-strategy decision (this manifest's recommendation in §7) |
| 2 | Prisma schema + core contracts (`packages/db`, `packages/core`-equivalent consumers) |
| 3 | Seed, auth, and bootstrap |
| 4 | Views + raw-SQL constraints verification |
| 5 | App (`apps/web/src`) — only where a real app change is required |

Phase numbering for core/app follows the Phase 0 app-impact findings (Phase 2 = core, Phase 5 = app).

---

## 1. Canonical target inventory

**Sources (canonical, in priority order):**

- `/home/chalex/projects/catalyst-design/catalyst.dbml` (2,043 lines; header ll.1–124, TableGroups ll.1964–2043) — canonical for tables/columns/enums/indexes/refs.
- `/home/chalex/projects/catalyst-design/views.sql` (812 lines) — canonical for views.
- `Catalyst-Functional-Requirements-v6.md` (862 lines; schema appendix l.816 declares the above canonical), `Catalyst-Non-Functional-Requirements-v2.md` (187 lines), `GLOSSARY.md` (135 lines).
- `schema-audit.md` is a regenerated verification artifact, **not** a source.

### 1.1 Counts (sync gate — must match exactly)

| Object | Count |
|---|---|
| Tables | **56** |
| PostgreSQL enum types | **48** |
| Ref relationships in DBML | **163** = 83 `>` required many-to-one + 76 `>?` nullable many-to-one + 4 `-` one-to-one |
| Views in `views.sql` | **25** (views are *not* tables; intentionally absent from DBML) |
| TableGroups | **7** (sum = 56) |
| DBML columns parsed for diff | 697 |

The 4 one-to-one (`-`) refs: `student_profiles.user_id`, `staff_profiles.user_id`, `placements.application_id`, `placements.external_request_id`.

### 1.2 Tables (56, DBML order)

`users, student_profiles, staff_profiles, sessions, accounts, verifications, two_factors, rate_limits, files, institutions, academic_terms, programs, sections, enrollments, adviser_assignments, skills, student_skills, companies, company_representatives, company_documents, company_verification_reviews, employer_claims, company_change_requests, postings, posting_programs, posting_skills, applications, offers, student_bookmarks, student_saved_searches, external_placement_requests, placements, placement_change_requests, company_complaints, requirements, requirement_templates, document_submissions, document_submission_versions, daily_journals, time_records, weekly_reports, announcements, announcement_files, account_correction_requests, privacy_requests, communication_threads, thread_participants, thread_messages, thread_message_files, notifications, jobs, policy_documents, policy_acceptances, audit_logs, system_settings, feature_flags`

### 1.3 Enums (48)

`UserRole, UserStatus, FileVisibility, ScanStatus, Semester, TermStatus, ProgramStatus, SectionStatus, EnrollmentStatus, AdviserAssignmentStatus, RepresentativeStatus, CompanyStatus, CompanyDocumentStatus, EmployerClaimStatus, ProtectedChangeStatus, PostingStatus, WorkArrangement (onsite only), ApplicationStatus, OfferStatus, ExternalPlacementStatus, ExternalCompanyReviewStatus, PlacementStatus, PlacementRequestType, PlacementRequestStatus, ComplaintStatus, RequirementStage, RequirementFrequency, RequirementStatus, DocumentSubmissionStatus, JournalStatus, TimeRecordStatus, WeeklyReportStatus, AnnouncementScopeType, AnnouncementStatus, ThreadStatus, NotificationType (18 values), PolicyType (terms_and_conditions, data_privacy_notice), PrivacyRequestType, PrivacyRequestStatus, ThreadSubjectType, CompanySource, CompanyDocumentType, VerificationDecision, PlacementSource, PostingSkillType, ParticipantRole, JobType, JobStatus`

**DBML header rule #3:** allowed status/type values live *only* in enum types; notes are descriptive; lifecycle transitions are still backend-validated. Free-text `varchar` exceptions: `audit_logs` previous/new_status + actor_role; participant_role in prose (a `ParticipantRole` enum exists in finalized DBML); `notifications`/`jobs` `subject_type varchar(40)`.

### 1.4 TableGroups (7)

| Group | Tables | n |
|---|---|---|
| `identity_auth` | users, student_profiles, staff_profiles, sessions, accounts, verifications, two_factors, rate_limits, files | 9 |
| `academics_skills` | institutions, academic_terms, programs, sections, enrollments, adviser_assignments, skills, student_skills | 8 |
| `companies_employers` | companies, company_representatives, company_documents, company_verification_reviews, employer_claims, company_change_requests | 6 |
| `postings_recruitment` | postings, posting_programs, posting_skills, applications, offers, student_bookmarks, student_saved_searches | 7 |
| `placements` | external_placement_requests, placements, placement_change_requests, company_complaints | 4 |
| `documents_journals_hours` | requirements, requirement_templates, document_submissions, document_submission_versions, daily_journals, time_records, weekly_reports | 7 |
| `announcements_comms_governance` | announcements, announcement_files, account_correction_requests, privacy_requests, communication_threads, thread_participants, thread_messages, thread_message_files, notifications, jobs, policy_documents, policy_acceptances, audit_logs, system_settings, feature_flags | 15 |

Distinct from GLOSSARY "Wayfinding groups" (6 admin-nav groups: Home, Setup, People, Companies, Records, Output) — do not conflate.

### 1.5 Views (25, `views.sql` only)

`vw_company_verification_queue, vw_posting_review_queue, vw_document_review_queue, vw_thread_inbox, vw_email_due_notifications, vw_posting_availability, vw_placement_compliance, vw_placement_hours_summary, vw_current_placement_roster, vw_adviser_advisees, vw_user_admin_roster, vw_privacy_requests_queue, vw_program_enrollment_summary, vw_verified_company_directory, vw_employer_claims_queue, vw_expiring_offers_queue, vw_placement_approval_queue, vw_external_placement_review_queue, vw_time_record_review_queue, vw_overdue_requirements, vw_application_pipeline, vw_complaints_queue, vw_weekly_report_review_queue, vw_account_correction_queue, vw_unread_notification_summary`

Header #11: views are canonical in `views.sql`, applied to live Neon, queried after scoped RBAC, never public. `vw_email_due_notifications` must be rewritten over `jobs` (see §3).

### 1.6 Slug / no-slug / polymorphic subjects

- **Slug tables (37):** `slug varchar(160) NOT NULL UNIQUE`, immutable, only public identifier — users, staff_profiles, files, institutions, academic_terms, programs, sections, enrollments, adviser_assignments, skills, companies, company_representatives, company_documents, company_verification_reviews, employer_claims, company_change_requests, postings, applications, offers, external_placement_requests, placements, placement_change_requests, company_complaints, requirements, requirement_templates, document_submissions, document_submission_versions, daily_journals, time_records, weekly_reports, announcements, account_correction_requests, privacy_requests, communication_threads, thread_messages, notifications, policy_documents.
- **No-slug tables (19):** student_profiles (1:1 via `users.slug`), sessions, accounts, verifications, two_factors, rate_limits, student_skills, posting_programs, posting_skills, student_bookmarks, student_saved_searches, announcement_files, thread_participants, thread_message_files, jobs, policy_acceptances, audit_logs, system_settings (keyed `setting_key`), feature_flags (keyed `flag_key`).
- Header #1/#2: every addressable table has `id BIGINT` PK (server-generated) **+ slug**; FKs use internal ids, **never** slugs. Polymorphic subjects (`communication_threads.subject_*`, `notifications.subject_*`, `audit_logs.entity_*`, `jobs.subject_*`) are type + internal id + slug **snapshot**, backend-validated, no FK. `jobs.subject_slug`, `audit_logs.entity_slug`, threads/notifications `subject_slug` are snapshot/deep-link helpers, **not** slug identity — do not add a `slug` column to jobs/audit_logs and do not expose internal `subject_id`/`entity_id`.
- Slugs carry ≥128 random bits (NFR SEC-05); readable prefix+random only for companies/postings; users/files opaque random, never PII. Slugs identify, never grant access.

### 1.7 Archivable set (11)

`archived_at / archived_by_id / archive_reason` on exactly: users, institutions, academic_terms, programs, sections, skills, companies, postings, requirements, announcements, policy_documents. Header #5: lifecycle status is never replaced by deletion. **Exception:** `daily_journals` uses `deleted_at/deleted_by_id` with ~5s undo then purge. Non-archivable tables end via their own status (e.g. completed/cancelled/terminated placements are preserved, never archived).

### 1.8 SQL-only constraints (9) — DBML syntax cannot express these

Header ll.39–67; must be created explicitly in PostgreSQL (pattern already used in worktree migrations: hand-appended plain SQL after Prisma DDL, `CREATE EXTENSION IF NOT EXISTS btree_gist` before the exclusion):

| # | Name | Definition |
|---|---|---|
| 1 | `uq_one_ongoing_placement` | `placements(student_id) WHERE status IN (pending_requirements, pending_deployment, active, inactive, pending_completion_review)` |
| 2 | `uq_one_ongoing_application` | `applications(student_id, posting_id) WHERE status IN (submitted, under_review, shortlisted, offered, offer_declined, expired)` |
| 3 | `uq_one_ongoing_external` | `external_placement_requests(student_id) WHERE status IN (draft, submitted, under_review, needs_revision, approved)` |
| 4 | `uq_one_live_offer` | `offers(application_id) WHERE status='pending'` |
| 5 | `uq_active_adviser_assignment` | `adviser_assignments(adviser_id, term_id, program_id, year_level, section_id) WHERE status='active'` |
| 6 | `uq_one_active_admin` | `users(institution_id, role) WHERE role='admin' AND status='active'` |
| 7 | `uq_one_active_term` | `academic_terms(institution_id) WHERE status='active'` |
| 8 | `uq_current_requirement` | `requirements(name, scope_term_id, scope_program_id, scope_year_level, scope_section_id, stage) WHERE is_current AND status='active'` |
| 9 | `no_overlap_approved` | `time_records EXCLUDE USING gist (student_id WITH =, tstzrange(time_in, time_out) WITH &&) WHERE status='approved'` (requires `btree_gist`) |

**dbml2sql warning:** dbml2sql reverses `-` one-to-one refs — swap endpoints in any generated SQL. (The two nullable one-to-one FKs on `placements` are already correct in Prisma; the exactly-one-pathway rule is a CHECK in neither schema — backend enforcement only, note as accepted.)

### 1.9 Other header decisions (sync-relevant)

- **#4 Roles:** role-bearing FKs all → `users.id`; expected role enforced backend/CHECK (5 roles in one users table). See auditor blocker, §5.
- **#6 Hours:** durations are integer minutes; official hours **derived** (approved `time_records` + approved `carry_over_minutes`), never a stored editable total; `required_hours_snapshot` on placements.
- **#7 Files:** metadata only, private object storage, `files.id` refs, no polymorphic file owner.
- **#8 Versioning:** never overwrite (requirements/templates/postings/submissions/resumes/approved records; posting revisions snapshot editable fields as `jsonb` in `audit_logs`).
- **#9 Better Auth on Neon:** `users` = BA user core (`modelName users`, `generateId: serial`) + admin/two-factor fields + Catalyst additionalFields; passwords in `accounts.password`; `student_id` in `student_profiles`, not users; `employee_id` in `staff_profiles` (nullable, unique when present).
- **#10 Dropped/not modelled:** `practicum_courses`, `holidays`, `evaluations` (PEF submission *is* the evaluation record), `adviser_assignment_sections`, `posting_revisions`, `weekly_report_journals`, `announcement_sections`, `notification_deliveries` were dropped in finalized naming. Not modelled: rule-based match scores/ranking, CSV/XLSX exports, posting slot availability (derived: slots − confirmed live offers), reports = queries.

### 1.10 Canonical seed/config facts

**(1) 13 programs** (FR ll.282–294; DBML `programs.note`): BSA Accountancy OJT4, BSAIS Accounting Information System OJT4, BSAT Accounting Technology OJT4, BSBA Business Administration OJT4, **BSCE Civil Engineering OJT3 (only exception)**, BSCRIM Criminology OJT4, BAEL English Language OJT4 (major = Mass Communication), BSHM Hospitality Management OJT4, BSIS Information Systems OJT4, BSPSYCH Psychology OJT4, BEEd Elementary Education OJT4, BSEd Secondary Education OJT4, BPEd Physical Education OJT4. All `required_hours_default = 300` (DBML default; FR "configurable"); abbreviation unique **per institution**; v1 = one institution (schema-ready multi). *Open input:* full names / `total_year_levels` per program are not fully given (except BAEL major); FR l.774 says confirm official names/OJT years/hours with school policy.

**(2) Standard requirements** (FR ll.124–139): pre-deployment — Resume, Memorandum of Agreement (MOA), Statement of Co-Responsibility (SCR), Endorsement Letter, Company Acceptance Form; during — Ledger (document submission, ≠ Daily Time Record), Weekly Accomplishment Report (structural, in `weekly_reports`); completion — Certificate of Completion, Performance Evaluation Form, Narrative Report (official name for final compilation). Daily Time Record is structural in `time_records`, not a submission row. Daily journals are private in-system notes, **not** file requirements. All requirements accept `pdf,docx` (`allowed_file_formats` CSV, magic-byte enforced); rows are versioned by scope (term/program/year/section) + stage + frequency + deadline, never hardcoded.

**(3) Policy documents:** `PolicyType = terms_and_conditions | data_privacy_notice` only. Exactly one `is_current` row per type; `unique(policy_type, version)`; material updates require re-acceptance; no acceptance on behalf of another. `policy_acceptances` unique(user, terms_policy, privacy_policy) records **both** versions + `accepted_at` + ip/user_agent consent evidence; `users.terms_policy_id` points at latest accepted. FR ll.784–814: one combined mandatory checkbox at activation/first login (all 5 roles), unchecked by default, backend-enforced, renewed on material update. **Blocker:** drafts `Catalyst-Terms-and-Conditions.md` / `Catalyst-Data-Privacy-Notice.md` are v1.0 "Draft for institutional approval" with effective date + PIC/DPO/operator/legal-entity placeholders unconfirmed — production publication blocked until institution confirms (FR l.814).

**(4) `system_settings` — 21 canonical keys** (`jsonb setting_value`, keyed `setting_key`, no slug):

| Key | Default |
|---|---|
| `files.max_size_bytes.image` / `.resume` / `.document` / `.compilation` | 2MB / 5MB / 10MB / 25MB |
| `uploads.per_user_quota_bytes` | 200MB (209,715,200) |
| `uploads.enabled` / `email.enabled` | true / true |
| `auth.rate_limit.window_seconds` / `.max_requests` | 60 / 100 |
| `auth.signin_window_seconds` / `auth.signin_max_requests` | 60 / 30 |
| `email.resend_cooldown_seconds` / `email.resend_max_per_hour` | 60 / 5 |
| `worker.batch_size` / `.max_attempts` / `.backoff_base_seconds` | 50 / 5 / 30 |
| `provider.timeout_seconds` | 10 |
| `pagination.default_page_size` / `.max_page_size` | 20 / 100 |
| `hours.daily_limit` | 480 min |
| `notification.retention_days` | 90 |

**(5) `feature_flags`:** separate table (`flag_key` unique immutable, `enabled` default false, global-only v1, no per-role/percentage targeting). Absent flag = disabled for optional features; core pathways **never** flagged; changes are `audit_logs` events; distinct from `system_settings` numeric config and uploads/email kill switches. Seeded AI flags ship **disabled**. Only concrete key named in the spec pack: `ai_resume_assistant.enabled`. FR names 3 deferred AI features (AI Resume Assistant; AI Weekly Accomplishment Report Assistant; AI-Assisted Internship Matching) but enumerates no canonical keys for the latter two. AI is deferred/not required for core acceptance (NFR COST-04; FR ll.658–664).

**Glossary language:** 5 roles (Admin single, cannot deactivate/archive self, cannot approve companies/official hours/completion; Company Manager owns company verification/claims/posting moderation/complaints; Adviser scoped-only approves deployment/hours/completion; Employer own company only; Student); onsite-only work arrangement; Ledger ≠ Daily Time Record; "Narrative Report" official; Needs revision ≠ Rejection; Archive ≠ deactivation/rejection/cancellation; Inactive = paused-not-ended; application status mirrors current offer (OfferDeclined/Expired are resting, not terminal); exactly one ongoing placement per student incl. Inactive.

---

## 2. Current worktree state (baseline for the diff)

Diff method (Phase 0 prisma-diff): all 697 DBML columns / 56 tables / 48 enums / 163 Refs parsed against the 9 worktree files in `packages/db/prisma/schema/`, matched by DB name (`@@map`, `@map`). **Worktree totals: 55 Prisma models, 47 enums.**

- **Tables:** only `jobs` missing; no extra tables.
- **FKs:** 160 of 163 DBML Refs present, no extras; the 3 missing are exactly the `institution_id` FKs (users/academic_terms/companies → institutions.id, Restrict). Every matched FK has identical `onDelete` and nullability.
- **Slug sets:** identical both sides (37 slugged, all `@unique VarChar(160) NOT NULL`; same slug-less set, `jobs` aside).
- **Archived trio:** identical on both sides for the same 11 tables.
- **Migrations in worktree** (`packages/db/prisma/migrations/`, 18 dirs + lock): `20261111120000_baseline`, `20261111233000_section_course_and_followups`, `20261111234500_role_and_term_invariants`, `20261112072920_soft_deactivate`, `20261112094350_add_program_ojt_start_year`, `20261112120000_student_id_eight_digits`, `20261118193827_design_sync`, `20261120110000_people`, `20261120140000_output`, `20261125144500_lcc_ojt_first_release`, `20261126090000_admin_convergence`, `20261126120000_lcc_release_guards`, `20261126130000_recruitment_approval_reason`, `20261126230000_folder_draft`, `20261129060000_readable_url_keys`, `20261209120000_onsite_only_work_mode`, `20261210120000_finalized_catalyst_schema`, `20261211000000_database_views`. Prior raw-SQL pattern (e.g. `20261118193827_design_sync/migration.sql` ~ll.533–575; finalized migration tail ~ll.2462–2512): Prisma DDL, then hand-appended `CREATE UNIQUE INDEX … WHERE …`, `CREATE EXTENSION IF NOT EXISTS btree_gist`, `EXCLUDE USING gist …` with `IF NOT EXISTS` / `DO $$ pg_constraint` guards.
- **App:** zero direct hits in `apps/web/src` for `emailStatus`, `preferredWorkArrangement`, `employeeId`, `offerAccepted/offerDeclined`, `"inactive"` literals — impact flows through core contracts and view-model unions (§5).

---

## 3. Per-table / per-enum gap table

| Item | DBML target | Current worktree state | Action | Phase |
|---|---|---|---|---|
| `jobs` table | Durable queue: `job_type, status, idempotency_key @unique nullable, subject_type/subject_id/subject_slug, payload JsonB, attempts, next_attempt_at, lease_expires_at, last_error, completed_at`, timestamps; indexes `jobs_type_status_next_attempt_idx`, `jobs_status_lease_idx`, `jobs_subject_type_subject_id_idx` | **Absent** — no model/`@@map`; email slice folded into `notifications.email_*`; no file_scan/export/storage_reconciliation/retention_purge queue | Add `jobs` model with all DBML columns + 3 indexes + idempotency unique; remove email_* columns from notifications (backfill, §7) | 2 |
| `JobType` enum | `email_notification, file_scan, export_generation, storage_reconciliation, retention_purge` | Absent from `enums.prisma` | Add enum, DBML `@map` values identical | 2 |
| `JobStatus` enum | `pending, processing, retry, completed, failed` | Absent | Add enum | 2 |
| `EmailStatus` enum (extra) | — not in DBML | Present; only used by `notifications.email_status @default(pending)` | Delete enum + column once `jobs` carries email state | 2 |
| `ApplicationStatus` | …offered, **offer_accepted, offer_declined**, rejected, withdrawn, closed, expired (mirrors current offer outcome) | 8 values: submitted, under_review, shortlisted, offered, rejected, withdrawn, closed, expired (no `offer_*`) | Add `offer_accepted`, `offer_declined` in DBML order | 2 |
| `NotificationType` | 18 values incl. **company_suspension, weekly_report_review** | 16 values, lacking those two | Add both `@map` values | 2 |
| `ThreadSubjectType` | incl. **weekly_report** | 10 values, lacking `weekly_report` | Add `weekly_report` | 2 |
| `UserStatus.inactive` (extra) | pending_activation/active/deactivated/archived | 5 values incl. `inactive` | Remove `inactive`; rewrite rows → `deactivated` before drop (data migration) | 2 |
| `TermStatus.inactive` (extra) | upcoming/active/closed/archived | 5 incl. `inactive` | Remove; rows → `closed` | 2 |
| `SectionStatus.inactive` (extra) | active/archived | 3 incl. `inactive` | Remove; rows → `archived` | 2 |
| `AdviserAssignmentStatus.inactive` (extra) | active/revoked/superseded | 4 incl. `inactive` | Remove; rows → `revoked`/`superseded` | 2 |
| `RepresentativeStatus.inactive` (extra) | active/replaced | 3 incl. `inactive` | Remove; rows → `replaced` | 2 |
| `RequirementStatus.inactive` (extra) | active/archived | 3 incl. `inactive` | Remove; rows → `archived` | 2 |
| `AnnouncementStatus.inactive` (extra) | draft/published/archived | 4 incl. `inactive` | Remove; rows → `archived` | 2 |
| `ThreadStatus.inactive` (extra) | open/closed/archived | 4 incl. `inactive` | Remove; rows → `closed`/`archived` | 2 |
| `users.institution_id` | Nullable FK → `institutions.id` Restrict; `idx_users_institution_id`; `uq_one_active_admin` on `(institution_id, role)` | No field/relation/index (only programs has institution_id); finalized migration `uq_one_active_admin` on `(role)` alone | Add `institutionId BigInt? @map(institution_id)` + Restrict relation + `@@index(…, idx_users_institution_id)`; fix partial unique to `(institution_id, role)` (drop/recreate) | 2 |
| `academic_terms.institution_id` | NOT NULL FK Restrict; `unique(institution_id, academic_year, semester)`; `uq_one_active_term` partial unique **absent** | No `institutionId`; `@@unique([academicYear, semester])` global; grep = 0 hits for `uq_one_active_term` in finalized migration | Add NOT NULL `institutionId` + Restrict; re-scope @@unique; append `CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_term ON academic_terms(institution_id) WHERE status='active'` | 2 (+4 verify) |
| `companies.institution_id` | NOT NULL FK Restrict; non-unique `idx_companies_employer_user_id` + `unique(institution_id, employer_user_id)` `uq_company_employer_per_institution` | No `institutionId`; `employerUserId @unique` alone (globally one company per employer) | Add NOT NULL `institutionId`; drop `@unique`; add composite unique + plain employer index | 2 |
| `programs` unique scope | `unique(institution_id, abbreviation)` `uq_program_abbreviation_per_institution` | `abbreviation @unique` alone; extra `idx_programs_institution_id` DBML lacks | Remove `@unique`; add composite unique; drop or justify the extra index | 2 |
| `offers` index | `idx_offers_application_id` on `(application_id)` (+ status/expires, offered_by) | Only `offers_status_expires_at_idx`, `idx_offers_offered_by_id` | Add `@@index([applicationId], map: idx_offers_application_id)` | 2 |
| `notifications` email columns (extra) | None — delivery state lives in `jobs` | 6 cols: `email_status` (EmailStatus, default pending), `email_sent_at`, `email_attempts`, `email_next_attempt_at`, `email_lease_expires_at`, `last_email_error` | Remove all 6 when `jobs` lands; keep `notifications_recipient_id_is_read_created_at_idx` (matches DBML) | 2 |
| `student_profiles.preferred_work_arrangement` (extra) | — not in DBML (`WorkArrangement` survives only for postings) | `preferredWorkArrangement WorkArrangement?` (identity.prisma l.134) | Remove column (or add to DBML explicitly — removal is the DBML-canonical path) | 2 |
| `uq_one_ongoing_placement` predicate | Includes `inactive` | Finalized migration: `WHERE status IN (pending_requirements, pending_deployment, active, pending_completion_review)` — `inactive` can duplicate | Drop/recreate index incl. `inactive` in new migration (`CREATE UNIQUE INDEX` cannot be altered) | 2/4 |
| `uq_one_ongoing_application` predicate | Includes `offer_declined`, `expired` resting states | Finalized migration: `WHERE status IN (submitted, under_review, shortlisted, offered)` only | Extend predicate + add enum values (above) in new migration | 2/4 |
| Slug / no-slug discipline | 37 slug tables; 19 no-slug; snapshot-only `subject_slug`/`entity_slug` | Sets identical both sides (jobs aside) | No schema change; guard in review: never add slug to the 19, never expose internal subject/entity ids | 2/4 |
| Archivable set | Exactly the 11 (§1.7); journals use deleted_at purge | Identical 11 both sides | No schema change; sync archive/restore behavior to these 11 only | 4 |
| Baseline counts | 56 / 48 / 163 (83+76+4) / 7 groups / 25 views | Prisma: 55 models / 47 enums; views present via `20261211000000_database_views` | Later phases diff generated schema against exact counts+name lists; views-mistaken-for-tables = failure | 4 |

Enum accounting (48 DBML vs 47 Prisma): 35 common enums match DBML exactly; 11 common enums differ (the 8 `inactive` extras listed above, plus `ApplicationStatus`, `NotificationType`, and `ThreadSubjectType` in the rows above); 2 are DBML-only (`JobType`, `JobStatus`); 1 is Prisma-only (`EmailStatus`). 35 + 11 + 2 = 48 DBML enums; 35 + 11 + 1 = 47 Prisma enums. **Note on the 8 `inactive` removals:** `inactive` is legitimately retained in `ProgramStatus, EnrollmentStatus, CompanyStatus, PostingStatus, PlacementStatus` — only the 8 listed enums lose it.

---

## 4. Seed / auth gaps

Confirmed-good in current seed (`packages/db/prisma/seed.ts`; prod via `scripts/seed-prod.ts`): exactly 13 programs matching FR (incl. BAEL major, BSCE OJT3, all `totalYearLevels=4`, single institution `main`); 10 standard requirements versionNo=1/isCurrent with `pdf,docx` (DTR/WAR correctly structural, not seeded as submissions); upload tiers exact (2MB/5MB/10MB/25MB = 2,097,152 / 5,242,880 / 10,485,760 / 26,214,400); kill switches present; all other NFR inventory keys present; BA tables all mapped in `identity.prisma` (BigInt autoincrement consistent with `generateId:"serial"`); DB-backed rate limiting implemented (`consumeRateLimit()` atomic upsert + 24h cleanup, wired as BA `customStorage`).

| Item | Target | Current state | Action | Phase |
|---|---|---|---|---|
| `feature_flags` seeding | AI flags seeded disabled; absent = disabled | **Zero rows seeded**; schema ready (`FeatureFlag`, enabled default false) but seed never upserts flags | Upsert disabled AI flags in `seed.ts` main(). **Key spelling unresolved:** spec pack names only `ai_resume_assistant.enabled`; seed-auth inventory lists `ai_resume_assistant, ai_weekly_report_assistant, ai_semantic_matching`. Confirm canonical `flag_key`s (suffix or not) before seeding; do not silently invent | 3 |
| Policy documents v1 | Versioned T&C + Privacy, one `is_current` per type, acceptances resolvable | **No `policy_documents` seeded** (schema + draft MDs exist) | Seed two draft v1 rows only (e.g. `terms-and-conditions-v1`, `data-privacy-notice-v1`); do **not** mark legally final/current for production until institution confirms controller/DPO/lawful bases/retention/providers (FR l.814 blocker) | 3 |
| `uploads.per_user_quota_bytes` | 209,715,200 (200MB) | 104,857,600 (100MB) — exactly half | Change seeded value; audit already-seeded envs (upsert overwrites on re-seed, tuned values lost) | 3 |
| Default admin | One active Admin `catalyst.jobportal@gmail.com`, MFA + secure recovery; `uq_one_active_admin` | **No admin created at all** — prod seed creates only a credential-less "system adviser" (`adviser@catalyst.seed`, createdBy FK); dev-only accounts use hardcoded `SeedPass1234!` + hand-rolled scrypt. Fresh prod DB cannot sign in | Seed default admin in both targets with forced password change on first login (`mustChangePassword` exists); credential via BA's own hashing/env secret, never the hardcoded dev password; decide whether system-adviser row stays. **Verify** whether direct `db.account` scrypt upserts actually verify through BA sign-in | 3 |
| BA two-factor / admin plugins | Admin MFA required; `two_factors` + `users.two_factor_enabled` exist | `packages/auth/src/index.ts` has `plugins: []` — `twoFactor()`/`admin()` not registered; columns dormant | Register plugins + additionalFields/session config; test TOTP enrolment for seeded admin — or explicitly document 2FA deferred and stop implying enforcement | 3 |
| Auth rate-limit source of truth | Seedable `auth.rate_limit.*` / `auth.signin_*` keys | Code hardcodes auth=10/60, api=100/60, ai=6/60 (`packages/db/src/rate-limit.ts`); seed advertises 100/60 + signin 30/60 — **inert**. Storage failure is **fail-open** in BA customStorage and `hooks.server.ts` | Pick one source of truth (read settings at auth construction and align values, or drop/relabel seed keys); explicitly accept-or-fix fail-open | 3 |
| BSIS required hours | FR default 300, configurable per program | Seed: BSIS = **486** (all others 300); appears in `sample-data.json`, not FR v6 text | Confirm 486 with school policy and cite it, or revert to 300. Do not leave undocumented | 3 (confirm in 1) |
| Narrative Report semantics | Completion requirement (official final compilation) | Seeded globally once, `isRequired=false`, no per-program scoped copy — optional for everyone | Confirm intended v1 behavior; if some programs require it, seed scoped rows; else document global-optional as the decision. Also confirm PEF-vs-compilation separateness (FR l.777) | 3 (confirm in 1) |
| Seed safety | Idempotent, prod refuses wrong Neon branch (confirmed) | Requirements seeded globally (all scope FKs null), versionNo forced to 1/isCurrent on every upsert; no seed tests for program/setting/requirement invariants | Acceptable for v1 if documented; add seed-invariant tests (§7 gates). Note re-seed reverts DB-edited requirement rows | 3/4 |

Resolutions needed before Phase 3 seeding (flag keys, BSIS 486, Narrative Report scope, policy publication status) should be recorded in the Phase 1 ADR (§7), not decided inside seed code.

---

## 5. App-impact list (`apps/web/src` only; HEAD `f593fef`)

| Item | DBML target | Current app state | Action | Phase |
|---|---|---|---|---|
| Notifications → `jobs` | Email delivery owned by `jobs` (`email_notification`, subject_type=notification, attempts/next_attempt_at/lease/last_error/completed_at); `vw_email_due_notifications` over jobs | No `emailStatus` hits; indirect via core `NotificationRow` (`queued\|sent\|failed`, error, attempts, sentAt): `routes/admin/+page.svelte` (failedNotices, noticeTones, resend dialog "keeps the failed row"), `home-view.ts`, `home.server.ts` (`sendQueuedNotices`/`retryNotice`), `lib/server/ojt/notices.server.ts` + student `home.server.ts` (`toNoticeView`), `lib/ojt/views.ts` `NoticeView` | **Phase 2 core:** derive NotificationRow by joining jobs (pending/retry/processing→queued, completed→sent, failed→failed; error≤last_error, attempts≤attempts, sentAt≤completed_at). **Phase 5 app:** only resend copy/flow changes if row shape preserved (resend = new job); if literals change to pending/completed, update `noticeTones`/`toneFor` + both `toNoticeView` mappers | 2, then 5 |
| Outbox → `jobs` | `outbox_event` dropped; `jobs` inserted in same tx with `idempotency_key` | Only hit: `routes/admin/home.server.ts:6,96` `deliverNoticeOutbox({now})` in `runDailyJobs` (+ feedback counts). Core `prisma-notice-outbox.ts` already references model absent from Prisma HEAD | **Phase 2:** replace outbox reads/writes with jobs (idempotency_key from notification id, lease-claim, retry via next_attempt_at). **Phase 5:** rename/replace the `runDailyJobs` step + counts; no other app file touches outbox | 2, then 5 |
| `preferredWorkArrangement` removal | Column deleted; `WorkArrangement` only for postings | **Zero hits.** All app onsite/workMode hits are posting-level, unaffected (`employer/postings/schemas.ts:40`, create/edit posting forms, `posting-form.ts`, `marketplace.server.ts`) | No app change. Phase 2: drop from Prisma + core reads/writes; do not add a UI preference field | 2 |
| `employee_id` nullable | `varchar(50) [unique]`, NULL until issued | **Zero hits.** Staff invite sends only name/email/role (`routes/admin/staff/invite/*`) | No app change — nullable makes existing flow valid. Phase 2: create staff_profiles with `employeeId=null`, never fabricate. Optional later: protected-change field to issue it | 2 |
| Application status literals | `offer_accepted, offer_declined` added (+ expired/closed already in DB enum); status mirrors live offer | `lib/ojt/views.ts:27-35` union = submitted\|under_review\|shortlisted\|interview\|offered\|accepted\|rejected\|withdrawn (`interview` is app/core-only; `accepted` ≠ DB). Exhaustive consumers: `format.ts` (`applicationTone` Record + labels), `application-guidance.ts` (`guidanceByStatus` Record; `status==='offered' && offerStatus!=='open'` at l.65), `employer-application-guidance.ts` (switch; default→closed masks new values), employer applications `+page.svelte` statusOptions, `employer-reads.server.ts` `toApplicationStatus`. Tests use `status:'accepted'` | **Phase 2:** core transitions emit offer_accepted/offer_declined/expired/closed (decline/expiry → resting states; new offer → offered). **Phase 5:** rename accepted→offer_accepted in views/format/guidance (or deliberate core mapping offer_accepted→accepted); add tones/labels/guidance/filter options for offer_declined/expired/closed; remove/replace `offered+offerStatus!=='open'` branches (`application-guidance.ts:65`, `employer-application-guidance.ts`, student applications `[id]/+page.svelte:47`, employer `[id]/application-interview-offer-actions.svelte:125`); update `student-offers-guidance.test.ts`, `employer-application-guidance.test.ts` | 2, then 5 |
| `inactive` removal (8 enums) | Removed from User/Term/Section/AdviserAssignment/Representative/Requirement/Announcement/Thread status | No `"inactive"` literal in app except `marketplace.server.ts:48` gate code `membership_inactive` (not a DB status — keep). App already avoids it (terms planned/active/closed; accountState/staff state active\|deactivated…) | No Phase 5 UI change. Phase 2 migration rewrites rows first (§7 mapping); core mappers must not reintroduce `inactive` | 2 |
| Better Auth granular names (f593fef) | `users.name` display-only, recomputed from given/middle/surname/extension; additionalFields `input:false`; `/update-user` hook deletes `ctx.body.name` | Displays valid (`user.name` in user-menu, role-shell, student-shell, admin layout, dashboard). **Broken:** `routes/admin/settings/profile/+page.svelte:24` `authClient.updateUser({name})` — stripped server-side, yet ll.27–33 toast "The name is saved" (**false success**). Granular student forms compatible iff core maps firstName→given_name + `deriveFullName`; employer signup relies on create-hook `parseFullName()` (single-token → givenName==surname) | **Phase 5:** make display name read-only (remove save+toast) **or** replace with granular inputs wired to a server endpoint that recomputes `users.name` (cannot use `authClient.updateUser`). Keep all `user.name` displays | 5 |
| **`auditor` role (structural blocker, pre-dates delta)** | Finalized `UserRole`: admin, company_manager, employer, student, adviser — **no auditor** | Full auditor surface exists: `routes/(auditor)/auditor/**`, `lib/server/ojt/auditor.server.ts`, `role-guard.ts` (`auditor→/auditor`), `routes/+layout.server.ts` protectedPrefixes, `work-nav.ts`, admin verification assign-auditor flows, `home-view.ts:14`, `staff-query.ts:25`. Core maps `AUDITOR→DatabaseUserRole.AUDITOR`, which generated client (company_manager) does not export — **already broken at HEAD** | **Decision required before sync (Phase 1/2):** either add `auditor` to DBML/Prisma `UserRole`, or remap app+core auditor→company_manager (work-nav, role-guard, actor.server.ts, staff invite/query schemas, verification assigns, home-view types). Do **not** delete the route group (orphans company-verification queue). Smallest-change paths: add to enum/DBML, or single core role-mapping constant in `actor.server.ts` | 1 (decide), 2/5 (implement) |
| AI routes + `institution_id` source | AI flags ship disabled, absent=disabled; core pathways never flagged. `users.institution_id` nullable (NULL for employer); terms/companies NOT NULL | `/ai`, `/api/ai`, `/api/neon/ai` unauthenticated, no flag check, `/ai` absent from protectedPrefixes; no featureFlag check anywhere in app. Institution: only a pass-through schema field in student edit; no selector in term/company creation UI | **Phase 5:** gate AI routes behind session+role+`ai_resume_assistant.enabled` (and add `/ai` to protectedPrefixes) or delete both route trees. Institution: core stamps actor's institution on term/company creation (single seeded institution) or app gets a selector; employer signup leaves `users.institution_id` NULL | 5 (core stamping in 2) |

---

## 6. Risks (consolidated)

1. **DBML-only import silently drops the 9 SQL-only constraints** and reverses `-` one-to-one FKs — one-ongoing-placement, live-offer, single-admin/term, and no-overlapping-approved-hours invariants unenforced. Mitigation: explicit raw SQL + per-invariant tests (§7); never `dbml2sql` output unreviewed.
2. **Hand-SQL fragility:** partial uniques + `EXCLUDE` exist only as migration tails; a future `prisma migrate dev` generated from `schema.prisma` alone will silently drop all 9. Mitigation: carry tail SQL verbatim in every generated migration; add a grep/count gate (§7).
3. **Predicates already drifted:** finalized migration omits `inactive` (placement), `offer_declined`/`expired` (application), and `uq_one_active_term` entirely; `uq_one_active_admin` is global `(role)`. Any sync must drop/recreate these, not assume migration = target.
4. **Missing `institution_id`** breaks per-institution scoping: term year+semester, program abbreviation, and employer company uniqueness are global in Prisma; single-admin guard is global. Multi-institution rows collide or leak.
5. **No `jobs` table** → no durable queue/idempotency for file_scan, export, storage reconciliation, retention purge; email state in `notifications` cannot represent processing/lease/retry/backoff or non-email types. Outbox core code already references a dropped model.
6. **Enum drift both ways:** extra `inactive` (8 enums) lets Prisma accept forbidden states; missing `offer_accepted/offer_declined/company_suspension/weekly_report_review/weekly_report` rejects/mis-mirrors required states. Dropping enum values fails on live rows — conversion mapping is a data decision (§7).
7. **Polymorphic subjects have no FKs by design** (threads/notifications/audit/jobs). Exposing internal ids or skipping backend subject validation breaks the security model; slugs must never be treated as access grants. Views (25) live only in `views.sql` — syncing from DBML alone loses all operational queues; exposing views without scoped RBAC leaks ids/slugs.
8. **Spec pack is canonical but not school-verified:** FR l.774ff calls itself a proposed master scope; NFR v2 header: "Proposed baseline; targets require testing and school approval." Program names/OJT years/hours, PEF separateness, retention, adviser authority, numeric NFR targets remain unconfirmed.
9. **Policy publication blocked:** drafts carry unconfirmed legal placeholders (effective date, operator/PIC/DPO, providers, retention). Seeding as final current versions would misrepresent compliance.
10. **Unspecified seed values invite invention:** AI flag keys beyond `ai_resume_assistant.enabled`, per-requirement scope/deadline defaults, `total_year_levels` per program, BSIS 486h — later phases must not silently invent these.
11. **Production bootstrap deadlock:** prod seed creates no credentialed user; dev accounts use hardcoded `SeedPass1234!` + hand-rolled scrypt whose verification through BA is unverified. First deployment needs manual DB intervention as-is.
12. **Fail-open rate limiting:** storage errors allow requests in both BA customStorage and `hooks.server.ts` — an unavailable `rate_limits` table silently disables auth throttling. Seeded auth limits (100/60, 30/60) disagree with hardcoded enforcement (10/60) — operator tuning has no effect; auditors will overstate limits.
13. **Schema/runtime drift:** `two_factors`, `users.banned/ban_*`, `two_factor_enabled`, `impersonated_by` exist but no BA plugin (`plugins: []`) writes them — audits may wrongly assume MFA/ban enforcement is active.
14. **App compile-time breakage:** widening `ApplicationStatus` breaks exhaustive Records (`applicationTone`, `guidanceByStatus`); employer guidance `default→closed` silently masks `offer_declined`/`expired` if missed. (`auditor` is already a HEAD typecheck break, independent of this delta.)
15. **Profile false-success bug (f593fef):** admin profile form reports "Name saved" while the server strips the change — silent data-integrity bug, independent of DB sync.
16. **Notifications semantics drift:** copy claims resend "keeps the failed row"; with `jobs` the failed job *is* the row — retry semantics, failedNotices counts, and `runDailyJobs` feedback can drift or double-send if `idempotency_key` isn't derived from notification/business event.
17. **Unauthenticated AI spend:** `/api/ai` + `/api/neon/ai` spend model tokens anonymously today; syncing `feature_flags` without gating leaves the path open.
18. **Seed overwrite hazards:** all `system_settings` upsert-update (admin tuning lost per re-seed; quota still 100MB vs 200MB target); requirements forced to versionNo=1/isCurrent (DB edits reverted, no versioning path); no seed-invariant tests — 13-program/tier values can drift silently.

---

## 7. Recommended Phase 1 ADR decision: incremental delta migration

### Decision

**Adopt incremental delta migrations on top of the existing 18-migration history. Do not squash/regenerate a baseline, and do not apply `dbml2sql` output directly.**

### Rationale

- The worktree is already 55/56 tables, 160/163 FKs, slug/archived sets identical — the delta is small and well-characterized (§3). A squash would throw away deployed-history safety for no benefit and risk the hand-written SQL tails that Prisma cannot regenerate.
- Neon is live (`views.sql` applied, finalized migration + views migration already landed). Incremental migrations preserve data paths the delta needs: `institution_id` backfill, `inactive` row rewrites, notifications→jobs backfill.
- `dbml2sql` is disqualified as a generator: it reverses `-` one-to-one refs (header warning) and cannot emit the 9 SQL-only constraints — the two highest-risk parts of this sync. DBML remains the *specification*; hand-reviewed migrations remain the *mechanism* (matching the existing pattern in `20261118193827_design_sync` and the finalized migration tail).

### Alternatives considered

| Alternative | Verdict |
|---|---|
| **A. Incremental delta migrations (recommended)** | Preserves history/data; each §3 item is a reviewable migration step; raw-SQL tail pattern already proven in-repo |
| B. Squash to new baseline from DBML | Rejected: loses applied-migration history on live Neon; forces drop/recreate of hand SQL; highest blast radius for a 1-table/7-enum delta; `dbml2sql` defects (above) |
| C. Regenerate via `prisma migrate dev` from corrected schema only | Rejected as sole mechanism: silently drops all 9 SQL-only constraints (Risk 2) unless tails are carried verbatim — at which point it *is* option A with extra steps |

### Ordered delta sequence (for Phase 2 planning; each step its own migration)

1. **Enums first:** add `JobType`, `JobStatus`, `offer_accepted/offer_declined`, `company_suspension/weekly_report_review`, `weekly_report`. (Additive only — safe before data moves.)
2. **`institution_id`:** add nullable → backfill from single seeded institution → set NOT NULL on `academic_terms`/`companies` → add Restrict FKs + indexes → re-scope uniques (programs abbreviation, companies employer, terms year/semester) → drop/recreate `uq_one_active_admin` on `(institution_id, role)` → add `uq_one_active_term`.
3. **`jobs` + notifications cutover:** create `jobs` (+indexes, idempotency unique); backfill one `email_notification` job per notifications row with pending email state (`idempotency_key` derived from notification id); rewrite `vw_email_due_notifications` over jobs; drop the 6 `email_*` columns + `EmailStatus` enum (last — after core reads jobs).
4. **`inactive` removal (8 enums):** rewrite rows per table — users→`deactivated`, terms→`closed`, sections/requirements/announcements→`archived`, threads→`closed`/`archived`, adviser_assignments→`revoked`/`superseded`, representatives→`replaced` — then drop values. Do this *before* step 5 if predicates reference affected statuses.
5. **Constraint corrections:** drop/recreate `uq_one_ongoing_placement` (add `inactive`), `uq_one_ongoing_application` (add `offer_declined`, `expired`); verify remaining 6 of the 9 by grep + `pg_indexes`/`pg_constraint` inspection; verify `btree_gist` present.
6. **Column removals/additions:** drop `student_profiles.preferred_work_arrangement`; add `idx_offers_application_id`; drop/justify `idx_programs_institution_id`.
7. **Phase 3 (seed/auth)** and **Phase 5 (app)** follow per §4–§5; `auditor` decision must land in Phase 1 so Phase 2 doesn't build on a broken role contract.

### Decisions the ADR must record in Phase 1 (before Phase 2 code)

1. `auditor` → add to `UserRole` (DBML+Prisma) **or** remap to `company_manager` — pick one (§5).
2. AI `feature_flag` canonical keys (with/without `.enabled` suffix) and full seeded set (§4).
3. BSIS 486h: confirm-with-citation or revert to 300 (§4).
4. Narrative Report: global-optional vs per-program scoped requirement (§4).
5. Policy docs: draft-only seeding until institution confirms publication blockers (§1.10).
6. Auth rate limits: single source of truth + fail-open accept/fix (§4).
7. BA plugins: register `twoFactor`/`admin` now or document deferred (§4).
8. `inactive` row-conversion mapping per table (step 4 above) — data decision, sign off explicitly.

### Verification gates (every later phase)

- Generated schema diffs to exactly **56 tables / 48 enums / 163 refs / 25 views** (§1.1) by DB name (`@@map`/`@map`), name lists included — views counted as views, never tables.
- All **9 SQL-only constraints** present in the database (`pg_indexes`/`information_schema`), each invariant exercised by a test (duplicate ongoing placement/application, second live offer, second active admin/term/adviser assignment per scope, non-current requirement clash, overlapping approved time record rejected).
- `prisma migrate dev` dry-run from corrected schema + carried tails produces **no diff** to the constraint set (guards Risk 2).
- Seed-invariant tests: 13 programs/OJT years, 21 settings keys+values, 10 requirements, quota bytes, flag/policy presence (§4).
- App typecheck green after `ApplicationStatus` widening; guidance/tone Records exhaustive; no `offered+offerStatus!=='open'` branches remain (§5).

---

*Phase 0 sources: specpack inventory, prisma-diff (DBML vs `packages/db/prisma/schema/`), app-impact (`apps/web/src` at `f593fef`), seed-auth (`packages/db/prisma/seed.ts`, `packages/auth`). Re-verify counts against sources before Phase 2 begins — this manifest is a synthesis, not a substitute for the canonical files in §1.*

---

## 8. Phase 1 freeze (2026-12-11)

The finalized spec is now frozen in this repo at [`docs/requirements/`](requirements/),
copied byte-identically from `/home/chalex/projects/catalyst-design` (verified with `cmp`;
same line counts): `catalyst.dbml` (2042), `views.sql` (812),
`Catalyst-Functional-Requirements-v6.md` (862), `Catalyst-Non-Functional-Requirements-v2.md`
(187), `GLOSSARY.md` (135), `Catalyst-Data-Privacy-Notice.md` (51),
`Catalyst-Terms-and-Conditions.md` (44), `schema-audit.md` (478). These frozen copies — not
the upstream repo — are the input to Phase 2.

Migration strategy is recorded in
[ADR 0001 — Incremental schema sync](adr/0001-incremental-schema-sync.md): one new incremental
Prisma migration on top of the existing 18-migration chain, no squash. No schema changes were
made in Phase 1.
