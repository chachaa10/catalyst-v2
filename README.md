# Catalyst

Catalyst is the La Concepcion College internship and OJT portal. One deployable application serves one school. The app is a Bun and Vite+ monorepo with SvelteKit presentation in `apps/web` and Effect services in `packages/core`.

## Implementation status

The five portal plans and cross-role decisions are documented. Start with [project status](PROJECT_STATUS.md) for the implementation inventory. Use the [two-level checklist](IMPLEMENTATION_CHECKLIST.md) to track verified work and the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) to understand dependencies. The checklist covers both existing functionality that needs verification and new development.

| Portal | Responsibilities | Delivery notes |
| --- | --- | --- |
| [Student](docs/plans/student-portal.md) | Apply or register an external host, confirm a placement and submit academic evidence | [Tasks](docs/plans/student-portal-wbs.md) · [Gaps](docs/plans/student-portal-open-gaps.md) |
| [Company Representative](docs/plans/employer-portal.md) | Manage one company’s postings, applications, offers and internal interns | [Tasks](docs/plans/employer-portal-wbs.md) · [Gaps](docs/plans/employer-portal-open-gaps.md) |
| [Company Auditor](docs/plans/company-auditor-portal.md) | Review host legitimacy, representative authority and protected changes | [Tasks](docs/plans/company-auditor-portal-wbs.md) · [Gaps](docs/plans/company-auditor-portal-open-gaps.md) |
| [OJT Adviser](docs/plans/ojt-adviser-portal.md) | Review agreements, hours, evaluations and completion for assigned programs | [Tasks](docs/plans/ojt-adviser-portal-wbs.md) · [Gaps](docs/plans/ojt-adviser-portal-open-gaps.md) |
| [Admin](docs/plans/admin-portal.md) | Manage accounts, enrollment, academic setup and aggregate oversight | [Tasks](docs/plans/admin-portal-wbs.md) · [Gaps](docs/plans/admin-portal-open-gaps.md) |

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

The integration setup creates one migrated template database and clones it per Vitest worker. The e2e setup creates a guarded `catalyst_e2e_` database, runs migrations, and serves the app with the Vite dev server and emulated Cloudflare bindings. Never point Playwright at the development database. Do not run the full e2e suite for local changes.

The [Check workflow](.github/workflows/check.yml) uses a shared [setup action](.github/actions/setup/action.yml) that caches Bun downloads, dependencies, and the generated Prisma client. Formatting and linting, typechecking, architecture rules, the Worker size guard, unit and component tests, plain integration tests, and mocked integration tests each run once. The Check and scheduled workflows run on a self-hosted runner with the `self-hosted` label. The runner needs Docker for the Postgres service containers and the PostgreSQL client (`psql`) for database setup. Check jobs publish Postgres on host port `55432` so they do not conflict with the local development database on `5432`. Vite Task caches typecheck, `db:generate`, and non-production builds with explicit source inputs, and the workflow restores that task cache between runs. CI splits browser journeys into role shards and a dedicated credential job. Run `bun run check:role-coverage` after you add or retag a browser spec or change module mocks in an integration test. That check verifies exact-once coverage of role and cross-role journeys, credential isolation, and the isolated mock suite list.

## Environment and deployment

Varlock generates typed accessors from each package `.env.schema` file. Do not commit secret values. Run `bun run env:generate` after a schema change. A standalone tool that needs app values must load that package schema and environment. Code generation alone does not initialize values for later commands. Bun automatic env loading is disabled in [bunfig.toml](bunfig.toml).

The [Wrangler config](apps/web/wrangler.jsonc) defines the Cloudflare Workers deployment. The app deploys with [`@sveltejs/adapter-cloudflare`](https://svelte.dev/docs/kit/adapter-cloudflare) and stores uploads in the `FILES` R2 bucket binding. Uploads and downloads use short-lived HMAC-signed URLs served by the app; the bucket stays private.

Before the first deploy, sign in to Cloudflare, create the R2 bucket, and configure the production environment:

```sh
cd apps/web
bunx wrangler login
bunx wrangler r2 bucket create catalyst-v2-files
```

Varlock resolves and uploads vars and secrets through `varlock-wrangler deploy`. Provide production values in `.env.production.local` (ignored) or as process environment variables, then deploy from the repository root:

```sh
APP_ENV=production bun run deploy:prod
```

Set `BETTER_AUTH_URL` to the deployed HTTPS origin. The R2 binding is local during `bun run dev`, so uploads need no cloud credentials in development. `bun run --cwd apps/web preview` runs the built Worker locally with `varlock-wrangler dev`. Run `bun run cf:typegen` after changing [wrangler.jsonc](apps/web/wrangler.jsonc) or the web env schema.

Pushes to `main` deploy production automatically through the [Check workflow](.github/workflows/check.yml). The deploy job runs after static checks, the Worker size guard, unit and integration tests, role browser shards, and credential browser journeys pass. It builds the production Worker without the shared task cache, applies pending production migrations, and deploys with `varlock-wrangler deploy`.

Add these GitHub Actions secrets before the first automatic deploy:

- `CLOUDFLARE_API_TOKEN` with account permissions Account Settings Read, Workers Scripts Write, and Workers R2 Storage Write.
- `CLOUDFLARE_ACCOUNT_ID`.
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEON_BRANCH`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_FUNCTION_HOST_SUFFIX`, `NEON_BRANCH_ID`, `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `NEON_REALTIME_URL`, and `NEON_REALTIME_SECRET`.

The automatic migration step does not create a Neon snapshot. Take a snapshot before you push a commit that includes a migration, per [ADR 0001](docs/adr/0001-incremental-schema-sync.md).

Run `bun run check:worker-size` before deployment to build the Worker and enforce the Cloudflare Free plan limits. The check covers the 64 MiB Worker upload limit, the 20,000 static asset file count, the 25 MiB per-file limit, the generated assets binding, and unexpected KV, D1, Durable Objects, Queue, Hyperdrive, or cron trigger entries. The Worker upload check warns above 50 MiB and fails above 60 MiB. See the [Cloudflare Free plan runbook](docs/agents/cloudflare-free-tier.md) for limits, dashboard guardrails, and usage checks. The CI workflow runs the same check on every pull request.

Use the pooled `DATABASE_URL` for app traffic and the direct `DATABASE_URL_UNPOOLED` for migrations. The [production migration script](scripts/migrate-prod.ts) and the [database guard](scripts/prod-database.ts) define accepted targets and configuration. **The production seed empties tables.** Do not use it for deployment, migration, or ordinary setup.

Verify env injection and connectivity separately on any preview deployment.

## Documentation

- [System overview](docs/specification/SYSTEM_OVERVIEW.md) indexes the shared specifications. Use the [audit decisions](docs/specification/DECISION_REGISTER.md) to resolve conflicts with earlier interviews.
- [Glossary](GLOSSARY.md), [domain model](docs/specification/DOMAIN_MODEL.md) and [permissions](docs/specification/ROLE_PERMISSIONS.md) define ownership and access. Some paths still use legacy names.
- [Architecture decisions](docs/adr/0002-six-layer-slices.md) cover module boundaries. See also [schema sync](docs/adr/0001-incremental-schema-sync.md) and the [design system](docs/adr/0003-design-system.md).
- [Agent guidance](AGENTS.md) covers development conventions, [issue tracking](docs/agents/issue-tracker.md) and [triage](docs/agents/triage-labels.md).

The [archived policy drafts](docs/requirements/archive) are stale. Use synthetic data for rehearsals. Confirm school-approved policies and operational ownership before live use.
