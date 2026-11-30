# catalyst-v2

An internship portal for third-year and fourth-year college students. The app connects students, employers, company auditors, OJT advisers, and admins.

## Product scope

The portal supports five roles:

| Role | Scope | Main work |
| --- | --- | --- |
| Student | Program | Profile, internship search, applications, weekly reports |
| Employer | Company | Company profile, postings, applicants |
| Company auditor | Institution or program | Company and MOA verification |
| OJT adviser | Section course | Weekly reports, hours, evaluations, completion |
| Admin | Global | Accounts, terms, sections, section courses, policy, operations |

The academic model is Program → Section → Section Course → Student. A section holds the program and the term. A section course holds the practicum course and the adviser. A student enrolls in one section course.

A user holds one role. A person with two roles needs two accounts. The identity module resolves the active role.

## Stack

- **SvelteKit** - Web framework and server routes.
- **Svelte 5** - UI components and runes.
- **Tailwind CSS 4** - Styling.
- **oRPC** - Type-safe API transport with OpenAPI support.
- **Prisma 7** - Database access and schema.
- **PostgreSQL** - Database engine.
- **Better Auth** - Credentials, sessions, and email verification.
- **Effect 4** - Typed server errors, dependency layers, and one runtime per process.
- **Turborepo and Bun** - Monorepo tasks and package management.
- **Oxlint and Oxfmt** - Lint and format.

## Architecture

The app uses a modular monolith with vertical slices. Each module keeps its business and persistence code together. Presentation stays thin.

| Layer | Location | Responsibility |
| --- | --- | --- |
| Presentation | `apps/web/src/routes` | Loads, form actions, route guards |
| Server bridge | `apps/web/src/lib/server` | Effect runtime, actor resolver, action mapper |
| Business | `packages/core/src/modules/*/domain` and `application` | Rules, use cases, ports |
| Persistence | `packages/core/src/modules/*/persistence` | Prisma adapters |
| Database | `packages/db/prisma` | Schema, migrations, generated client |
| Transport | `packages/core/src/transport/orpc` | oRPC adapter |

A form action validates input, calls one use case, and maps the result. A form action does not import Prisma. A module exposes only its `*.public.ts` facade to other modules. A state change and its audit row share one transaction.

## Project structure

```text
catalyst-v2/
├── apps/
│   └── web/                  # SvelteKit app, routes, form actions
├── packages/
│   ├── core/                 # Business modules and oRPC transport
│   │   └── src/modules/
│   │       └── identity/     # Reference vertical slice
│   ├── auth/                 # Better Auth configuration
│   ├── db/                   # Prisma schema, migrations, client
│   └── config/               # Shared TypeScript configuration
├── docs/                     # Architecture, roles, decisions, handoff
└── refs/                     # Agent reference material
```

## Modules

The target module map is `identity`, `academics`, `students`, `organizations`, `verification`, `internships`, `applications`, `placements`, `documents`, `notifications`, `audit`, and `reporting`.

The identity slice is the reference. It defines the module shape for the other slices.

## Getting started

Install the dependencies:

```bash
bun install
```

Generate the Prisma client:

```bash
bun run db:generate
```

Start the local database. `bun run dev` runs this step too. See [Local database](#local-database).

```bash
bun run db:up
```

Set the database connection in `apps/web/.env.local`. Apply the migrations:

```bash
bun run db:migrate
```

Start the development server:

```bash
bun run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Commands

| Command                   | Purpose                                           |
| ------------------------- | ------------------------------------------------- |
| `bun run dev`             | Start the Postgres container and all applications |
| `bun run build`           | Build all applications                            |
| `bun run dev:web`         | Start only the web application                    |
| `bun run check`           | Run Oxlint and Oxfmt                              |
| `bun run check-types`     | Check TypeScript and Svelte types                 |
| `bun run db:generate`     | Generate the Prisma client                        |
| `bun run db:up`           | Start the local Postgres container                |
| `bun run db:down`         | Stop the local Postgres container                 |
| `bun run db:migrate`      | Create and apply a migration                      |
| `bun run db:migrate:prod` | Apply pending migrations to production            |
| `bun run db:seed`         | Load the development seed data                    |
| `bun run db:seed:prod`    | Empty every table, then load the seed data        |
| `bun run db:studio`       | Open Prisma Studio                                |
| `bun run auth:generate`   | Regenerate the Better Auth schema                 |

`bun run db:migrate:prod` reads `DATABASE_URL` or `DATABASE_URL_UNPOOLED` from the environment. When neither variable exists, it reads the repository root `.env.neon.production.local`. It uses the unpooled URL when both variables exist. It refuses the development host.

`bun run db:seed:prod` reads the same env file. It uses the pooled URL. It refuses the development host and any local host. The seed empties every table before it loads the data, so run it only against a production database.

## Documentation

- [Documentation index](docs/README.md)
- [Product brief](PRODUCT.md)
- [Planning](docs/planning.md)
- [Requirements](docs/requirements.md)
- [Admin pages](docs/admin-pages.md)
- [Architecture](docs/architecture.md)
- [Role matrix](docs/role-matrix.md)
- [Domain glossary](docs/domain-glossary.md)
- [Decisions](docs/decisions.md)
- [Progress](docs/progress.md)
- [Handoff](docs/handoff.md)
- [Identity module](packages/core/src/modules/identity/README.md)

## Current state

The foundation and the identity slice are complete. The planning docs await school review. The first admin needs a one-time CLI bootstrap. The schema needs the SectionCourse model, company suspension, weekly report revisions, and the archive reason. Route guards, tests, and the remaining modules are next.

## Local database

`docker-compose.yml` runs PostgreSQL 18 in a container. `bun run dev` starts it before the applications. To start it alone, run this command:

```bash
bun run db:up
```

The container publishes port 5432 and keeps the data in the `catalyst-v2_postgres-data` volume. The health check waits until the server accepts connections.

The local connection settings are:

| Setting  | Value       |
| -------- | ----------- |
| Host     | `localhost` |
| Port     | `5432`      |
| User     | `postgres`  |
| Password | `postgres`  |
| Database | `neondb`    |

Use this value in `apps/web/.env.local`:

```text
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/neondb"
DATABASE_URL_UNPOOLED="postgresql://postgres:postgres@localhost:5432/neondb"
```

The database name matches the Neon branch name. The Neon Realtime probe and the seed script read the name from the URL. Keep `NEON_BRANCH=development` in the same file, because `bun run db:seed` refuses any other value.

Only the database is local. Neon Auth, Neon Realtime, object storage, and the AI gateway still use the cloud development branch. Unset those values only if you also remove the code that reads them.

Stop the container and keep the data:

```bash
bun run db:down
```

Remove the container and all local data:

```bash
docker compose down --volumes
bun run db:up
bun run db:migrate
bun run db:seed
```

The commit history holds no local credential. The Neon development URL stays in `.env.neon.development.local` for a rollback.

## Browser tests

Start the local Postgres service and install Chromium once:

```bash
bun run db:up
bunx playwright install chromium
```

Run the spec you changed, or omit the filter to run every browser test:

```bash
bun run test:e2e:local navigation-issue-42
```

The local command uses the Docker Postgres connection without changing `.env.local`. It rebuilds the app and resets only the guarded `catalyst_e2e_*` database. Run one browser test command at a time in a checkout because the build, ports, and fixtures are shared.

CI runs two Playwright shards on separate runners. Each shard uses one worker because some tests change shared records. The **Browser journeys** check passes only after both shards pass.

## Environment configuration

Each app owns its environment schema in `.env.schema`. Varlock generates `src/env.ts` during installation. Run `bun run env:generate` after a schema change. Commit schemas, and keep secrets in ignored env files or the deployment platform.

Import the generated `ENV` accessor in application code. Shared database and auth packages receive configuration or initialized clients from the application. See [Varlock's monorepo guide](https://varlock.dev/guides/monorepos/).

Bun's automatic env loading is disabled in `bunfig.toml`. The framework integration or server bootstrap loads Varlock. Node deployments must include Varlock and its dependencies with the app schema.

Run standalone Node or Bun tools that use Varlock from the owning app directory. They load that app's schema and env files. `env:generate` only generates TypeScript files. It does not initialize environment values in a later command.

## Auth schema

After a change to auth plugins or schema options, run `bun run auth:generate` from the project root. The script runs the Better Auth CLI through `varlock run` from the owning app directory. It loads the auth instance from `src/services.ts`. Review the schema changes, then apply them with the database workflow.

## Deployment

The app targets Vercel. `vercel.json` defines the services.

- `bun run deploy:setup` links the project.
- `bun run env:preview` syncs local env files to the preview environment.
- `bun run env:production` syncs local env files to production.
- `bun run deploy` creates a preview deployment.
- `bun run deploy:prod` deploys to production.
- `bun run deploy:check` runs a dry-run check.

Vercel Services share project environment variables. A deploy does not upload local `.env` files. Run the env sync command before the first deploy. Pass Vercel CLI flags to the sync command when needed.

Production builds encrypt the injected env with `_VARLOCK_ENV_KEY`. Set the key in Vercel for preview and production. For a local production build, write the key to `apps/web/.env.varlock-key` as `_VARLOCK_ENV_KEY=<key>`. The local key does not need to match the Vercel key. Generate the key with `bunx varlock generate-key --plain`. Git ignores the file.
