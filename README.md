# catalyst-v2

Catalyst is the La Concepcion College internship and OJT portal. See the [documentation index](docs/README.md) for the school workflow, pilot gates, and architecture.

## Getting started

Use Bun, Node, and Docker. In a fresh worktree:

```sh
bun run prepare:worktree
bun run db:up
bun run db:migrate
bun run db:seed
bun run dev
```

Check the development database settings before running database commands. Keep the web and database package settings pointed at the same local database. See [Compose](docker-compose.yml), the [web env schema](apps/web/.env.schema), and the [database env schema](packages/db/.env.schema). Use `NEON_BRANCH=development` when loading dev fixtures. Read the URL from the server output and use the [local sign-in guide](docs/agents/dev-login.md). `bun run dev` starts the full stack and writes its output to `.pi/logs/dev.log`. Use `bun run dev:web:logged` for a web-only server with logs at `.pi/logs/dev-web.log`.

`bun run db:down` stops the local database without removing the data volume. Do not pass `--volumes` unless you intend to delete local data.

## Checks

See [package scripts](package.json) for checks and tests.

Run `bun run test:unit -- --run` for the full Vitest suite. Use `--project unit` for tests that do not need Postgres. Use `--project integration` for database tests. Name database tests `*.integration.test.ts`. The integration project migrates one temporary database, clones it for each worker, and cleans up its own databases. Start local Postgres with `bun run db:up` before this project. Set `TEST_DATABASE_URL` only to use another test Postgres server.

For browser behavior, run only the affected spec locally against Docker Postgres:

```sh
bunx playwright install chromium
bun run test:e2e:local navigation-issue-42
```

Run one browser command at a time per checkout. The [Playwright config](playwright.config.ts) builds the app and uses a guarded test database. Do not point it at an existing app database. CI runs the full suite.

CI runs eight Playwright shards on separate runners. Each shard uses one worker because some tests change shared records. The **Browser journeys** check passes only after all shards pass. Browser jobs build the production bundle. The separate **Lint, format, and types** check verifies TypeScript and Svelte.

## Environment and deployment

Varlock generates typed accessors from each package's `.env.schema`. Do not commit secret values. Run `bun run env:generate` after a schema change. A standalone tool that needs app values must load that package's schema and environment. Code generation alone does not initialize values for later commands. Bun's automatic env loading is disabled in [bunfig.toml](bunfig.toml).

The [Vercel config](vercel.json) defines the deployment. Before the first deploy, link the project and sync environment values for the intended target. Use the scripts in [package.json](package.json). Preview and production need a configured `_VARLOCK_ENV_KEY`. For a local production build, use an ignored `apps/web/.env.varlock-key` with a locally generated key.

Use the pooled `DATABASE_URL` for app traffic and the direct `DATABASE_URL_UNPOOLED` for migrations. The [production migration script](scripts/migrate-prod.ts) and [database guard](scripts/prod-database.ts) define accepted targets and configuration. **The production seed empties tables.** Do not use it for deployment, migration, or ordinary setup.

The Prisma adapter was checked against local Postgres and an isolated hosted Neon branch for #63. That was not a Vercel preview check. Verify env injection and connectivity separately on any preview deployment.
