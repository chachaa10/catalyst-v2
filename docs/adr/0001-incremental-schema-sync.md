# ADR 0001: Incremental schema sync onto the existing migration chain

- **Status:** Accepted (Phase 1 spec freeze, 2026-12-11)
- **Target repo (worktree):** `/home/chalex/projects/fix-database-schema-migrations`
- **Frozen spec:** [`docs/requirements/`](../requirements/) — copied byte-identically from
  `/home/chalex/projects/catalyst-design` (see §Context); line counts verified at freeze.
- **Delta manifest:** the Phase 0 delta manifest §3 lists the gaps this migration must
  close; §7 recommends this strategy. The manifest file was later removed; see git history.

## Context

The canonical spec (`catalyst.dbml`: 56 tables / 48 enums / 163 refs; `views.sql`: 25 views)
differs from the worktree Prisma schema (55 models / 47 enums) by a small, characterised delta:
the missing `jobs` table and its enums, 3 missing `institution_id` FKs, enum drift
(`inactive` extras, missing `offer_accepted`/`offer_declined`/`company_suspension`/
`weekly_report_review`/`weekly_report`), extra `notifications.email_*` columns and
`student_profiles.preferred_work_arrangement`, and three drifted/absent SQL-only partial
uniques. See the Phase 0 manifest §3 for the per-item table.

The worktree already has a **finalized, auditable 18-migration chain** in
`packages/db/prisma/migrations/` (`20261111120000_baseline` …
`20261211000000_database_views`, plus `migration_lock.toml`), including hand-appended raw SQL
(partial uniques, `btree_gist` exclusion constraint) that Prisma cannot regenerate from
`schema.prisma` alone. The finalized-schema and database-views migrations have already landed
on live Neon.

## Decision

**Sync the schema with ONE new incremental Prisma migration applied on top of the existing
18-migration chain. Do not squash, regenerate a baseline, or apply `dbml2sql` output.**

The single new migration carries, in order (Phase 0 manifest §7):

1. Additive enum changes (`JobType`, `JobStatus`, `offer_accepted`/`offer_declined`,
   `company_suspension`/`weekly_report_review`, `weekly_report`).
2. `institution_id` columns (nullable → backfill from the single seeded institution →
   `NOT NULL` where required) with Restrict FKs, re-scoped uniques, corrected
   `uq_one_active_admin`, and `uq_one_active_term`.
3. The `jobs` table (+ indexes, idempotency unique) with a backfill of one
   `email_notification` job per pending notifications row, then removal of the six
   `notifications.email_*` columns and the `EmailStatus` enum; `vw_email_due_notifications`
   rewritten over `jobs`.
4. Row rewrites for the eight `inactive` enum removals (users→`deactivated`,
   terms→`closed`, sections/requirements/announcements→`archived`,
   threads→`closed`/`archived`, adviser_assignments→`revoked`/`superseded`,
   representatives→`replaced`), then dropping those enum values.
5. Drop/recreate of the drifted partial uniques (`uq_one_ongoing_placement`,
   `uq_one_ongoing_application`) and verification of all 9 SQL-only constraints.
6. Remaining column/index changes (`preferred_work_arrangement` removal,
   `idx_offers_application_id`).

Rejected alternatives: squashing to a new baseline (loses applied-migration history on live
Neon, destroys hand-written SQL tails, highest blast radius for this delta size) and
`dbml2sql` generation (reverses `-` one-to-one refs and cannot emit the 9 SQL-only
constraints). DBML stays the specification; hand-reviewed migration SQL stays the mechanism.

## Consequences

- **History preserved:** the 18 existing migrations stay untouched and auditable; deployments
  that already applied them see only the one new migration. No `prisma migrate reset` /
  baseline-shadow-db tricks on any environment with data.
- **Data paths preserved:** backfills (institution scoping, `inactive` rewrites,
  notifications→jobs) run inside the migration against live rows instead of being lost in a
  drop/recreate.
- **Single reviewable unit:** the whole DBML↔Prisma delta lands (or fails) atomically, so the
  Phase 0 §7 verification gates (56 tables / 48 enums / 163 refs / 25 views; all 9 SQL-only
  constraints present and exercised) can be checked against exactly one migration. The cost:
  the migration is large and must be reviewed as ordered steps, with the hand-SQL tail carried
  verbatim — a future plain `prisma migrate dev` from `schema.prisma` alone would silently
  drop the 9 SQL-only constraints, so the tail is load-bearing, not decorative.
- **Spec freeze is the input, not the output:** `docs/requirements/` is now the frozen copy of
  record in this repo. Later spec changes in `catalyst-design` do not flow in automatically;
  re-freezing is a deliberate copy + this ADR being superseded or amended.

## Rollback

Prisma migrations have no automatic down-migration. Rollback therefore means, in order of
preference:

1. **Before applying:** create/restore-point a Neon branch (or snapshot) of the target
   database. This snapshot is the rollback mechanism — take it before `migrate deploy`.
2. **After applying, if the migration is wrong:** restore that branch/snapshot and redeploy
   the previous revision. Do not hand-edit the applied migration or `_prisma_migrations`
   rows to fake a rollback, and do not squash the chain to escape a bad migration.
3. **If data has been written against the new schema** (e.g. `jobs` rows, rewritten statuses):
   a snapshot restore loses that data, so a forward-fix migration is preferred; only use
   snapshot restore when the new-schema writes are known disposable. Any manual reverse SQL
   must be reviewed as its own change — there is no safe generic down-script, because enum
   value removals and dropped columns (`email_*`, `preferred_work_arrangement`) are
   destructive by design.
