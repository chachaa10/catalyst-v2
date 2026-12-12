# Database changes

The [schema folder](schema) describes the current records. Read the [SQL migrations](migrations) too. Partial indexes and constraints may exist only there. Do not replace migration history with a schema push.

Regenerate Better Auth's schema with `bun run auth:generate` after auth schema changes. The script reapplies the repository's custom auth fields. Review the resulting diff before creating a migration.

Rehearse migrations on a disposable copy. Keep earlier records and decision snapshots. Earlier approvals, accreditation, and time entries are not signed WAR or recruitment evidence. Do not infer hours targets from legacy values or the [synthetic seed](seed.ts).

Use the [invariants check](../scripts/check-db-invariants.ts) with a disposable seeded database. The [adapter check](../scripts/check-docker-prisma.ts) creates a disposable local database per run. See [deployment guidance](../../../README.md#environment-and-deployment) for production migration and seed precautions.

The seed entry point is [seed.ts](seed.ts). Scenario rows live in [seed-scenario.ts](seed-parts/seed-scenario.ts). One small deterministic scenario exists. The old bulk fixtures with 1,000 students do not exist.
