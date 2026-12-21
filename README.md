# catalyst-v2

Catalyst is the La Concepcion College internship and OJT portal. One deployable application serves one school. The app is a Bun and Vite+ monorepo with SvelteKit presentation in `apps/web` and Effect services in `packages/core`.

## Getting started

Use Bun and Docker. In a fresh worktree, run:

```sh
bun run prepare:worktree
bun run db:up
bun run db:migrate
bun run db:seed
bun run dev
```

Check the development database settings before you run database commands. Keep the web and database package settings pointed at the same local database. See [Compose](docker-compose.yml), the [web env schema](apps/web/.env.schema), and the [database env schema](packages/db/.env.schema). Use `NEON_BRANCH=development` when you load dev fixtures. Read the URL from the server output. See the [local sign-in guide](docs/agents/dev-login.md) for the seed accounts. `bun run dev` starts the full stack and writes output to `.pi/logs/dev.log`. Use `bun run dev:web:logged` for a web-only server with logs at `.pi/logs/dev-web.log`.

On a local migrated `neondb` database, `bun run db:seed` also loads the demo volume. It inserts 10,000 synthetic rows across the schema. Demo file rows hold metadata only and do not create real uploads. Sign in with the accounts in the [local sign-in guide](docs/agents/dev-login.md). A repeat run skips the demo volume when the expected marker and counts are present. A partial marker check fails the seed and does not repair an incomplete demo dataset.

`bun run db:down` stops the local database without removing the data volume. Do not pass `--volumes` unless you intend to delete local data.

## Checks

See [the command list](AGENTS.md#commands) for the checks and [package scripts](package.json) for the full list.

The integration setup creates one migrated template database and clones it per Vitest worker. The e2e setup creates a guarded `catalyst_e2e_` database, runs migrations, and starts a storage stub on port 9000. Never point Playwright at the development database. Do not run the full e2e suite for local changes.

## Environment and deployment

Varlock generates typed accessors from each package `.env.schema` file. Do not commit secret values. Run `bun run env:generate` after a schema change. A standalone tool that needs app values must load that package schema and environment. Code generation alone does not initialize values for later commands. Bun automatic env loading is disabled in [bunfig.toml](bunfig.toml).

The [Vercel config](vercel.json) defines the deployment. Before the first deploy, link the project and sync environment values for the intended target. Use the scripts in [package.json](package.json). Preview and production need a configured `_VARLOCK_ENV_KEY`. For a local production build, use an ignored `apps/web/.env.varlock-key` with a locally generated key.

Use the pooled `DATABASE_URL` for app traffic and the direct `DATABASE_URL_UNPOOLED` for migrations. The [production migration script](scripts/migrate-prod.ts) and the [database guard](scripts/prod-database.ts) define accepted targets and configuration. **The production seed empties tables.** Do not use it for deployment, migration, or ordinary setup.

Verify env injection and connectivity separately on any preview deployment.

## Documentation

- Start with [shared portal workflows](docs/plans/cross-portal-workflows.md) and [superseded requirements](docs/plans/superseded-requirements.md). The portal transport decision lives in [ADR 0002](docs/adr/0002-six-layer-slices.md).
- [Current domain glossary](GLOSSARY.md) and [student portal](docs/plans/student-portal.md).
- [Company Representative decisions](docs/plans/employer-portal.md), [work breakdown](docs/plans/employer-portal-wbs.md) and [implementation gaps](docs/plans/employer-portal-open-gaps.md).

- [ADR 0001](docs/adr/0001-incremental-schema-sync.md), [ADR 0002](docs/adr/0002-six-layer-slices.md), and [ADR 0003](docs/adr/0003-design-system.md) - architecture decisions.
- [Local sign-in](docs/agents/dev-login.md) - seed accounts for a local browser check.
- [Issue tracker](docs/agents/issue-tracker.md) and [triage labels](docs/agents/triage-labels.md) - agent process notes.
- `docs/requirements/` - frozen finalized specs. Treat them as historical input, not as a description of this branch.
