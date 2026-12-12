# catalyst-v2

Catalyst is the La Concepcion College internship and OJT portal. One deployable application serves one school. The app is a Bun and Turborepo monorepo with SvelteKit presentation in `apps/web` and Effect services in `packages/core`.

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

`bun run db:down` stops the local database without removing the data volume. Do not pass `--volumes` unless you intend to delete local data.

## Checks

See [package scripts](package.json) for the full list.

- `bun run check` runs Ultracite, the native element check, and the ui-barrel check.
- `bun run check-types` runs Turborepo TypeScript checks and Svelte checks.
- `bun run test:unit -- --run --project unit` runs the Vitest unit suite. Unit tests live next to the code as `*.test.ts` files.
- `bunx vitest run --project integration` runs integration tests against per-worker test databases. Name integration tests `<name>.integration.test.ts`. The boilerplate lives in `apps/web/test/integration/`.
- `bun run test:e2e:local <spec>` runs one Playwright spec against the Vite dev server. Name e2e tests `<name>.e2e.spec.ts`. The boilerplate lives in `apps/web/test/e2e/`.

The integration setup creates one migrated template database and clones it per Vitest worker. The e2e setup creates a guarded `catalyst_e2e_` database, runs migrations, and starts a storage stub on port 9000. Never point Playwright at the development database. Do not run the full e2e suite for local changes.

## Environment and deployment

Varlock generates typed accessors from each package `.env.schema` file. Do not commit secret values. Run `bun run env:generate` after a schema change. A standalone tool that needs app values must load that package schema and environment. Code generation alone does not initialize values for later commands. Bun automatic env loading is disabled in [bunfig.toml](bunfig.toml).

The [Vercel config](vercel.json) defines the deployment. Before the first deploy, link the project and sync environment values for the intended target. Use the scripts in [package.json](package.json). Preview and production need a configured `_VARLOCK_ENV_KEY`. For a local production build, use an ignored `apps/web/.env.varlock-key` with a locally generated key.

Use the pooled `DATABASE_URL` for app traffic and the direct `DATABASE_URL_UNPOOLED` for migrations. The [production migration script](scripts/migrate-prod.ts) and the [database guard](scripts/prod-database.ts) define accepted targets and configuration. **The production seed empties tables.** Do not use it for deployment, migration, or ordinary setup.

Verify env injection and connectivity separately on any preview deployment.

## Documentation

- [Project structure](docs/project-structure.md) - the current tree, the core slices, and the layer map.
- [ADR 0001](docs/adr/0001-incremental-schema-sync.md), [ADR 0002](docs/adr/0002-six-layer-slices.md), and [ADR 0003](docs/adr/0003-design-system.md) - architecture decisions.
- [Local sign-in](docs/agents/dev-login.md) - seed accounts for a local browser check.
- [Issue tracker](docs/agents/issue-tracker.md) and [triage labels](docs/agents/triage-labels.md) - agent process notes.
- `docs/requirements/` - frozen finalized specs. Treat them as historical input, not as a description of this branch.
