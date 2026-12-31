---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# ADR 0001: Incremental schema sync onto the existing migration chain

- **Status:** Superseded by Prisma ORM 8 (2026-12-31). The legacy migration chain and its Prisma 7 schema were removed; use `packages/db/prisma/migrations8/app`, `pre-baseline.sql` and `hand-sql.sql` instead.
- **Frozen spec:** [`docs/requirements/`](../requirements/), copied from `catalyst-design`. The files were later pruned of duplicated and superseded sections for readability. Git history keeps the full original copy.

## Context

The canonical spec (`catalyst.dbml`: 56 tables, 48 enums, 163 refs; `views.sql`: 25 views) differs from the Prisma schema (55 models, 47 enums) by one missing `jobs` table, 3 missing `institution_id` FKs, enum drift, extra `notifications.email_*` columns and `student_profiles.preferred_work_arrangement`, and absent SQL-only partial uniques.

The historical repository had a finalized 18-migration chain in `packages/db/prisma/migrations/`, including hand-appended raw SQL for partial uniques and a `btree_gist` exclusion constraint. That chain was removed when the repository moved to Prisma ORM 8.

## Decision

Sync the schema with one new incremental Prisma migration on top of the existing chain. Do not squash, regenerate a baseline or apply `dbml2sql` output.

The migration applies these steps in order:

1. Additive enum changes.
2. `institution_id` columns with backfill, Restrict FKs, re-scoped uniques and corrected `uq_one_active_admin` and `uq_one_active_term`.
3. The `jobs` table with indexes and an idempotency unique, a backfill from pending notification rows, then removal of the six `notifications.email_*` columns and the `EmailStatus` enum. Rewrite `vw_email_due_notifications` over `jobs`.
4. Row rewrites for the eight `inactive` enum removals, then drop those values.
5. Drop and recreate the drifted partial uniques (`uq_one_ongoing_placement`, `uq_one_ongoing_application`) and verify all 9 SQL-only constraints.
6. Remaining column and index changes.

Rejected alternatives: squashing loses applied-migration history on live Neon, destroys the hand-written SQL tails and has the largest blast radius. `dbml2sql` reverses one-to-one refs and cannot emit the 9 SQL-only constraints. DBML stays the specification and hand-reviewed migration SQL stays the mechanism.

## Consequences

- Existing migrations stay untouched and auditable. Deployments that applied them see only the new migration. Never run `prisma migrate reset` or baseline tricks on an environment with data.
- Backfills run inside the migration against live rows instead of being lost in a drop and recreate.
- The delta lands atomically and can be verified against one migration. The cost is a large migration that reviewers must read as ordered steps. The hand-SQL tail is load-bearing: a plain `prisma migrate dev` from `schema.prisma` alone would silently drop the 9 SQL-only constraints.
- `docs/requirements/` is the frozen copy of record. Later changes in `catalyst-design` require a deliberate re-freeze and an amendment or new ADR.

## Rollback

Prisma has no automatic down-migration. Rollback works in this order:

1. **Before applying:** create a Neon branch or snapshot of the target database. That snapshot is the rollback mechanism.
2. **After a wrong migration:** restore the snapshot and redeploy the previous revision. Do not hand-edit the applied migration or `_prisma_migrations` rows. Do not squash the chain to escape a bad migration.
3. **After new-schema writes:** a snapshot restore loses that data. Prefer a forward-fix migration. Use snapshot restore only when the new writes are disposable.

Any manual reverse SQL needs its own review. There is no safe generic down-script because enum value removals and dropped columns are destructive by design.
