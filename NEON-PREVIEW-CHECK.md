# Neon branch check for #63

This records the hosted database checks for the single Prisma adapter.

## Environment

The app now uses `@prisma/adapter-pg` through `createPrismaClient` in
`packages/db/src/index.ts`. No code imports `@prisma/adapter-neon`.

The Vercel preview file in this checkout contains `[SENSITIVE]` placeholders,
and `vercel env pull --environment preview` refuses to download secret values.
I used the isolated Neon branch in `.env.neon.development.local` instead. It is
separate from the production endpoint in `.env.neon.production.local`.

Sanitized endpoints:

- pooled: `ep-wild-pine-azkjov28-pooler.c-3.ap-southeast-1.aws.neon.tech`
- direct: `ep-wild-pine-azkjov28.c-3.ap-southeast-1.aws.neon.tech`
- database: `neondb`

No credentials appear in this file.

## Checks

1. Pooled read and write passed. A temporary `institution` row was created
   through the app's `createPrismaClient` factory with `DATABASE_URL`, read back
   with the same client, and deleted.
2. Direct migration access passed. `bunx prisma migrate status` with
   `DATABASE_URL_UNPOOLED` reported all 15 migrations present and the schema up
   to date. No migration was applied to hosted data.
3. Production Node build passed with the pooled connection string and the
   repository's CI environment values.
4. Pool size review: the factory passes the connection string to `PrismaPg`,
   which creates a `pg.Pool` with the library default of 10 connections per
   process. The app does not override it. The Neon pooler endpoint still owns
   the hosted connection ceiling. Keep this value under review when Vercel
   concurrency increases.

## Decision

The same PrismaPg factory works against local Docker Postgres and an isolated
Neon branch through pooled and direct endpoints. `@prisma/adapter-neon` is no
longer used by the app and can be removed.

This is not evidence from a Vercel preview deployment. If deployment-specific
env injection differs, repeat the read and write after the preview secrets are
made available.
