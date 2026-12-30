# Prisma 8 migration working notes (disposable)

Branch `prisma-8` in worktree `/home/chalex/projects/prisma-8`, rebased onto `main` at da5e3b12 (system-managed permissions). Current commit: b16fb593. User asked for status updates every 5 minutes (automation `aut_2c7949220001yLHURXXQPp0Yf7`).

## Status

- **Completed**
  - Prisma 8.0.1 CLI and `@prisma/orm-*` packages installed; `prisma` scripts use `contract emit`, `db update`, `db migrate`.
  - Native Prisma 8 contract at `packages/db/prisma/contract.prisma`, aligned with live database; `contract.json`/`contract.d.ts` emitted to `packages/db/prisma/generated8/`.
  - Baseline migration `packages/db/prisma/migrations8/app/20261230T1514_init` plus `pre-baseline.sql`, `hand-sql.sql` and their runner scripts; fresh database verified through pre-baseline -> `db migrate` -> hand SQL -> `db verify`.
  - `packages/db/src/index.ts` exports Prisma 8 `createPrismaClient`, `Database`, `DatabaseClient`, `contract`; `packages/db/src/enums.ts` exports 63 enum types/values from the contract.
  - `packages/core/src/shared/transaction.ts`, `packages/db/src/rate-limit.ts`, `apps/web/src/lib/server/database.server.ts` converted.
  - Better Auth custom `CustomAdapter` in `packages/auth/src/prisma8-adapter.ts`; `signInEmail` verified against local DB.
  - Rebase onto `main` da5e3b12 completed; all 29 conflicts resolved preserving `main` behavior (system-managed permissions, removal of `permission_grants` and data requests, auditor restrictions) with Prisma 8 queries.
- **Completed (query rewrite)**
  - 0 Prisma 7 query calls and 0 legacy `Prisma.*`/`@catalyst-v2/db/generated` references in source.
  - Removed `@prisma/client`, `@prisma/adapter-pg`, old Prisma 7 `prisma/schema/` files, `scripts/patch-auth-schema.ts`, `./generated` export and `prisma/generated*` directories.
  - Updated `packages/db/tsconfig.json`, `tsconfig.seed.json`, `.github/actions/setup/action.yml` and root `vite.config.ts` cache paths to `generated8`.
- **Completed after the initial rewrite**
  - Architecture rule in `packages/core/test/architecture.test.ts` keeps non-test `apps/web` off Prisma ORM imports and `db.orm` calls; client construction, request database context, rate limits and 17 web auth/worker queries moved behind `@catalyst-v2/core`.
  - Removed all Prisma 7 artifacts: `P2002` error-code checks, stale generated-dir ignores and schema links, the 65-file legacy `prisma/migrations/` chain, its 4 dependent integration tests and identity rehearsal SQL scripts. ADR 0001 is marked superseded.
  - `typecheck` 0 errors, architecture 12/12, unit 781/781.
- **In progress**
  - None; no subagents running.
- **Blocked**
  - `bun run check:fast` reports ~2,070 lint errors, mostly oxlint type-aware `no-unsafe-*` diagnostics on Prisma 8 `.aggregate` callbacks despite clean `tsc`, plus style findings.
  - Known integration failures on the Prisma 8 branch: `applications-capacity.integration.test.ts` and `identity-organizations.integration.test.ts`.
- **Deferred to a future phase**
  - Prisma 8-native migration rollback, recovery rehearsal and REL-01 database-invariant tests (replacing the deleted Prisma 7 rehearsal coverage). Recorded in package 8.6 and `docs/plans/admin-portal-open-gaps.md`.
- **Planned**
  - Clear lint until `bun run check` is green, fix remaining integration failures, run e2e and Worker size checks.

## Decisions

- Full one-pass rewrite from Prisma ORM 7.10.1 to Prisma ORM 8.0.1, as requested.
- `prisma.config.ts` points `contract` at native Prisma 8 `prisma/contract.prisma` (printed from the Prisma 7 schema and aligned to the live DB), with `output: "prisma/generated8"` and `migrations.dir: "prisma/migrations8"`.
- `DatabaseClient` is `Pick<Database, "orm" | "sql" | "raw" | "query" | "execute">`, covering both client and transaction contexts.
- Better Auth uses a custom `CustomAdapter` over the Prisma 8 raw SQL lane because `better-auth` 1.7.31's `prismaAdapter` accepts only Prisma 7 clients.
- ADR 0001 hand-written SQL invariants are preserved outside the generated baseline: `pre-baseline.sql` (btree_gist + `placement_daily_limit_minutes()`) before migration, `hand-sql.sql` (15 partial indexes, 1 gist exclusion constraint, 25 views) after migration. Do not drop them.

## Prisma 7 -> 8 query mapping

Read `/home/chalex/projects/prisma-8/packages/db/node_modules/@prisma/orm-postgres/skills/prisma-8/references/queries.md` and `queries-postgres.md`. Short version:

- Models: `db.orm.public.<PascalCaseModel>`, including inside transactions (`tx.orm.public.<Model>`). Storage table names in `db.sql.public.<snake_case_table>`.
- Reads: `.where(...).select('a','b').include('rel', (r) => ...).orderBy((x) => x.field.desc()).limit(n).offset(n).all() / .first() / .firstOrThrow()`.
- Counts: `.aggregate((a) => ({ total: a.count() }))` returns `{ total: number }`. Relation counts: `.include('rel', (r) => r.count())` lands on `row.rel`, not `row._count.rel`.
- Writes: `.create({...})`, `.createAll([...])`, `.createAndCount([...])`, `.where(...).updateFirst({...})`, `.where(...).updateAndCount({...})`, `.where(...).deleteFirst()`, `.where(...).deleteAndCount()`, `.where(all()).deleteAll()`, `.upsert({ create, update, conflictOn })`.
- Operators: `.where((x) => x.field.gt(v))`, `.like`, `.ilike`, `and`, `or`, `not`, `all`, `optionalFilters` from `@prisma/orm-postgres/orm-client`. `undefined` is forbidden in filters; use `.with(...)`.
- Raw SQL: `db.raw.sql`...`.returnsRow({ col: codecOrColumnRef }).build()` + `db.query(plan)`; `.affectedCount().build()` + `db.execute(plan)`.
- Transactions: `db.transaction(async (tx) => ...)`; row locks via `.forUpdate()` / `.forShare()`.
- `@db.Date`, `@db.Time`, `@db.Timetz` fields read and write ISO 8601 strings in Prisma 8 (`pg/date-string@1`), not `Date`.
- Errors: unique violation has `sqlState === '23505'`; no `P2002` / `P2025`.
- Types: `Models.public_X`, `Scalars<...>`, `Shape<...>`, `ResultType<typeof query>` from `@catalyst-v2/db/generated8` and `@prisma/orm-postgres/components/runtime`.