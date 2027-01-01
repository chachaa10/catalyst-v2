---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Catalyst

Catalyst is the La Concepcion College internship and OJT portal. One deployable application serves one school. The app is a Bun and Vite+ monorepo with SvelteKit presentation in `apps/web` and Effect services in `packages/core`.

## Implementation status

Start with [project status](PROJECT_STATUS.md) for the implementation inventory. Use the [two-level checklist](IMPLEMENTATION_CHECKLIST.md) to track verified work and the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md) for dependencies. The checklist covers both existing functionality that needs verification and new development.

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
bun run db:migrate
bun run db:seed:many
bun run dev
```

Keep the web and database package settings pointed at the same local database. See [Compose](docker-compose.yml), the [web env schema](apps/web/.env.schema) and the [database env schema](packages/db/.env.schema). Use `NEON_BRANCH=development` when you load dev fixtures. Read the URL from the server output or `apps/web/.evlog/logs/dev.log`. `bun run dev` starts Postgres, Mailpit and the full web stack, then writes that log. Development SMTP points to Mailpit on `localhost:1025` and captures every email at `http://localhost:8025`. See the [local sign-in guide](docs/agents/dev-login.md) for the seed accounts.

Every seed command clears existing public data before loading the selected dataset. `bun run db:seed:many` loads the development reference data, scenario accounts, policies and, on a local migrated `neondb` database, the demo volume with 10,000 synthetic rows. `bun run db:seed` is an alias for `db:seed:many`. `bun run db:seed:minimum` loads only the minimum reference data: institution, programs, requirements, skills, feature flags, system settings and the development Admin. Demo file rows hold metadata only. `bun run db:down` stops the local database without removing its data volume. Pass `--volumes` only to delete local data.

## Checks

See [the command list](AGENTS.md#commands) for the checks and [package scripts](package.json) for the full list. The integration setup creates one migrated template database and clones it per Vitest worker. The e2e setup creates a guarded `catalyst_e2e_` database and serves the app with emulated Cloudflare bindings. Never point Playwright at the development database. Do not run the full e2e suite for local changes.

The [Check workflow](.github/workflows/check.yml) uses a shared [setup action](.github/actions/setup/action.yml) that caches Bun downloads, dependencies and the generated Prisma client. Formatting, linting, typechecking, architecture rules, the Worker size guard, unit and component tests, plain integration tests and mocked integration tests each run once. The [recruitment](.github/workflows/recruitment-jobs.yml) and [verification](.github/workflows/verification-queue.yml) schedules use GitHub-hosted Ubuntu runners. Both need access to the database in the `DATABASE_URL` repository secret. The Check workflow uses a self-hosted runner. The runner needs Docker for Postgres service containers and `psql` for database setup. Check jobs publish Postgres on host port `55432` so they do not conflict with the local database on `5432`. CI restores the Vite Task cache between runs and splits browser journeys into role shards and a dedicated credential job.

## Environment and deployment

Varlock generates typed accessors from each package `.env.schema` file. Do not commit secret values. Run `bun run env:generate` after a schema change. A standalone tool that needs app values must load that package schema and environment. Code generation alone does not initialize values for later commands. Bun automatic env loading is disabled in [bunfig.toml](bunfig.toml).

The [Wrangler config](apps/web/wrangler.jsonc) defines the Cloudflare Workers deployment. The app deploys with [`@sveltejs/adapter-cloudflare`](https://svelte.dev/docs/kit/adapter-cloudflare) and stores uploads in the private `FILES` R2 bucket. Uploads and downloads use short-lived HMAC-signed URLs served by the app.

Before the first deploy, sign in to Cloudflare, create the R2 bucket and configure the production environment:

```sh
cd apps/web
bunx wrangler login
bunx wrangler r2 bucket create catalyst-v2-files
```

Varlock resolves and uploads vars and secrets through `varlock-wrangler deploy`. Provide production values in `.env.production.local` (ignored) or as process environment variables. Then deploy from the repository root:

```sh
APP_ENV=production bun run deploy:prod
```

Set `BETTER_AUTH_URL` to the deployed HTTPS origin. Production SMTP uses Gmail at `smtp.gmail.com:587`. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASSWORD` in `.env.production.local` (ignored) or as process environment variables. `SMTP_USER` is the Gmail address and `SMTP_PASSWORD` is a Gmail App Password with spaces removed. The R2 binding is local during `bun run dev`. `bun run --cwd apps/web preview` runs the built Worker locally with `varlock-wrangler dev`. Run `bun run cf:typegen` after changing [wrangler.jsonc](apps/web/wrangler.jsonc) or the web env schema.

Pushes to `main` deploy production through the [Check workflow](.github/workflows/check.yml) after static checks, the Worker size guard, unit and integration tests, role browser shards and credential browser journeys pass. The deploy job builds without the shared task cache, applies pending production migrations and deploys with `varlock-wrangler deploy`. Keep Cloudflare Workers Builds disconnected from this repository, including its saved GitHub repository connection. Pull requests and feature branches run CI only. Production deployment belongs to the main-branch deploy job only.

Add these GitHub Actions secrets before the first automatic deploy:

- `CLOUDFLARE_API_TOKEN` with Account Settings Read, Workers Scripts Write and Workers R2 Storage Write.
- `CLOUDFLARE_ACCOUNT_ID`.
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEON_BRANCH`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NEON_FUNCTION_HOST_SUFFIX`, `NEON_BRANCH_ID`, `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASSWORD`.

The automatic migration step does not create a Neon snapshot. Take a snapshot before you push a commit that includes a migration, per [ADR 0001](docs/adr/0001-incremental-schema-sync.md).

Run `bun run check:worker-size` before deployment. See the [Cloudflare Free plan runbook](docs/agents/cloudflare-free-tier.md) for limits, dashboard guardrails and usage checks. Use pooled `DATABASE_URL` for app traffic and direct `DATABASE_URL_UNPOOLED` for migrations. The [production migration script](scripts/migrate-prod.ts) and [database guard](scripts/prod-database.ts) define accepted targets.

The production minimum seed is a separate bootstrap, not the development seed. Run `bun run db:seed:minimum:prod` after migrations with the Admin variables from the [identity cutover guide](docs/plans/legacy-identity-inventory.md). `bun run db:seed:prod` is an alias. It upserts the institution, 13 programs, requirements, skills, feature flags and system settings, and links the Admin to the institution. It clears existing public data before seeding and skips policies, terms, sections, the development Adviser, scenario records, demo data and development credentials. `bun run db:seed:many:prod` clears existing public data and loads the full synthetic development dataset against the production target, including development accounts and the demo volume. Use it only on a disposable production-like database. The Admin handover mode does not clear existing data. Production seed commands require typing `yes` to confirm before replacing data. Verify env injection and connectivity separately on any preview deployment.

## Documentation

- [System overview](docs/specification/SYSTEM_OVERVIEW.md) indexes the shared specifications. Use the [audit decisions](docs/specification/DECISION_REGISTER.md) to resolve conflicts with earlier interviews.
- [Glossary](GLOSSARY.md), [domain model](docs/specification/DOMAIN_MODEL.md) and [permissions](docs/specification/ROLE_PERMISSIONS.md) define ownership and access. Some paths still use legacy names.
- [Architecture decisions](docs/adr/0002-six-layer-slices.md) cover module boundaries. See also [schema sync](docs/adr/0001-incremental-schema-sync.md) and the [design system](docs/adr/0003-design-system.md).
- [Agent guidance](AGENTS.md) covers development conventions, [issue tracking and triage](docs/agents/issue-tracker.md).

The [archived policy drafts](docs/requirements/archive) are stale. Use synthetic data for rehearsals. Confirm school-approved policies and operational ownership before live use.
