# Prisma 8 migration working notes (disposable)

Status: in progress on branch `prisma-8` (worktree `~/projects/prisma-8`), rebased onto `main` at da5e3b12 (system-managed permissions). Foundation, contract, migrations, and Better Auth adapter complete. Query rewrite in progress: ~1,000 Prisma 7 call sites remain (533 core, 324 web tests, 95 seed, 43 web src) across parallel agents. Full `bun run typecheck` does not pass yet.

## Decisions

- Full one-pass rewrite from Prisma ORM 7.10.1 to Prisma ORM 8.0.1, as requested.
- The contract is now native Prisma 8 PSL at `packages/db/prisma/contract.prisma`, printed from the Prisma 7 schema and aligned to the live database (8 hand-written unique constraints, enum member order, default expression). `prisma.config.ts` points `contract` at it. Emitted artefacts: `packages/db/prisma/generated8/contract.json` and `contract.d.ts` (commit both).
- `packages/db/src/index.ts` exports `createPrismaClient`, `Database`, `DatabaseClient`, `contract`. `DatabaseClient` is `Pick<Database, "orm" | "sql" | "raw" | "query" | "execute">` and covers both client and transaction contexts.
- Better Auth uses a custom `CustomAdapter` in `packages/auth/src/prisma8-adapter.ts` (Prisma 8 raw SQL lane over the auth tables) because `better-auth` 1.7.31's `prismaAdapter` accepts only Prisma 7 clients. Verified with `signInEmail` against the local DB.
- `packages/db/src/rate-limit.ts` uses `db.raw.sql` instead of `$queryRaw`.
- SQL-only constraints from ADR 0001 (partial uniques, exclusion constraints) must be preserved in the Prisma 8 migration baseline. Do not drop them.

## Package changes so far

- Root catalog: `@prisma/orm-postgres`, `@prisma/orm-framework`, `@prisma/orm-family-sql`, `@prisma/orm-target-postgres`, `@prisma/orm-toolchain` at `~8.0.1`, plus `pg`, `@types/pg`, `temporal-polyfill`, `dotenv`.
- `prisma` devDependency in `packages/db` is `^8.0.1`; scripts now run `prisma contract emit`, `prisma db update`, `prisma db migrate`.
- `@prisma/orm-postgres` added to `packages/db`, `packages/core`, `packages/auth`, `apps/web`.
- `scripts/migrate-prod.ts` runs `prisma db migrate`.

## Prisma 7 -> 8 query mapping

Read `/home/chalex/projects/prisma-8/packages/db/node_modules/@prisma/orm-postgres/skills/prisma-8/references/queries.md` and `queries-postgres.md` for the authoritative API. Short version:

- Models: `db.orm.public.<PascalCaseModel>`, including inside transactions (`tx.orm.public.<Model>`). Storage table names in `db.sql.public.<snake_case_table>`.
- Reads: `.where(...).select('a','b').include('rel', (r) => ...).orderBy((x) => x.field.desc()).limit(n).offset(n).all() / .first() / .firstOrThrow()`.
- Counts: `.aggregate((a) => ({ total: a.count() }))` returns `{ total: number }`. Relation counts: `.include('rel', (r) => r.count())` puts the count on `row.rel` (not `row._count.rel`).
- Writes: `.create({...})`, `.createAll([...])`, `.createAndCount([...])`, `.where(...).updateFirst({...})`, `.where(...).updateAndCount({...})`, `.where(...).deleteFirst()`, `.where(...).deleteAndCount()`, `.where(all()).deleteAll()`, `.upsert({ create, update, conflictOn })`.
- Operators: `.where((x) => x.field.gt(v))`, `.like('%x%')`, `.ilike('%x%')`, `and`, `or`, `not`, `all`, `optionalFilters` from `@prisma/orm-postgres/orm-client`. `undefined` is forbidden in filters; use `.with(...)`.
- Raw SQL: `db.raw.sql`...`.returnsRow({ col: codecOrColumnRef }).build()` + `db.query(plan)`; `.affectedCount().build()` + `db.execute(plan)`.
- Transactions: `db.transaction(async (tx) => ...)`; row locks via `.forUpdate()` / `.forShare()`.
- `@db.Date`, `@db.Time`, `@db.Timetz` fields read and write ISO 8601 strings in Prisma 8 (`pg/date-string@1`), not `Date`.
- Errors: unique violation has `sqlState === '23505'`; no `P2002` / `P2025`.
- Types: `Models.public_X`, `Scalars<...>`, `Shape<...>`, `ResultType<typeof query>` from `@catalyst-v2/db/generated8` and `@prisma/orm-postgres/components/runtime`.

## Migration handoff status

- Local database signed with Prisma 8 contract signature (`db sign` succeeded) and `prisma db verify` passes.
- Baseline migration at `packages/db/prisma/migrations8/app/20261230T1514_init` (includes removal of `permission_grants` from main commit da5e3b12). Note: `prisma db migrate` on an existing database skips the baseline because the signed contract signature matches; on a fresh database it creates all tables, then `apply-hand-sql.ts` adds partial indexes, exclusion constraint, and 25 views.
- Hand-written SQL-only prerequisites from ADR 0001 are preserved outside the generated baseline:
  - `packages/db/prisma/pre-baseline.sql` (btree_gist extension + `placement_daily_limit_minutes()` function) applied by `packages/db/scripts/apply-pre-baseline.ts` before `prisma db migrate`.
  - `packages/db/prisma/hand-sql.sql` (15 partial unique/performance indexes, 1 gist exclusion constraint, 25 views) applied idempotently by `packages/db/scripts/apply-hand-sql.ts` after `prisma db migrate` / `prisma db update`.
  - Fresh database workflow verified end to end: pre-baseline -> `prisma db migrate` -> hand-sql -> `prisma db verify` passes.

## Verification checklist


- `bun run typecheck`
- `bun run check`
- `bunx vp test --project unit --run`
- `bunx vp test --project integration --run`
- `bun run test:e2e:local <spec>`
- `bun run check:worker-size`