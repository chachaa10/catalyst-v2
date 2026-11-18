# catalyst-v2

Agent instructions for this repository. Read this file and `docs/README.md` before you change code.

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions, and the server bridge.
- `packages/core` - business modules, persistence adapters, and oRPC transport.
- `packages/db` - Prisma schema, migrations, and the generated client.
- `packages/auth` - Better Auth configuration.
- `packages/config` - shared TypeScript configuration.

## Architecture

The app uses a modular monolith with vertical slices. Each module has a domain layer, an application layer, a persistence layer, and a contract. Presentation lives in `apps/web`. The database layer lives in `packages/db`. A module exposes only its `*.public.ts` facade to other modules. Read `docs/architecture.md` before you change a module boundary.

The identity module is the reference slice. Read `packages/core/src/modules/identity/README.md`.

## Error handling

Do not use `try` and `catch` in server code. Use Effect for fallible work. Use `runServerEffect` when the handler must branch on failure. Browser code uses `settle`. Oxlint enforces this rule as `catalyst/no-try`.

## Commands

- `bun run dev` - start the app.
- `bun run check` - run Oxlint and Oxfmt.
- `bun run check-types` - run TypeScript and Svelte checks.
- `bun run db:generate` - generate the Prisma client.
- `bun run db:push` - apply the schema to the database.
- `bun run db:migrate` - create and apply a migration.
- `bun run auth:generate` - regenerate the Better Auth schema.

## Documentation

- [Docs index](docs/README.md)
- [Architecture](docs/architecture.md)
- [Role matrix](docs/design/shared/permissions-matrix.md)
- [Domain glossary](docs/shared/glossary.md)
- [Decisions](docs/design/shared/design-decisions.md)
- [Admin spec](docs/01-admin/01-overview-and-permissions.md)

## Contents

- [Code Standards](refs/code-standards.md) — formatting, lint, TypeScript, Svelte, and tests.
- [Effect](refs/effect.md) — Effect v4 services, errors, layers, and runtime bridge.

## Writing

Use simplified technical English. Keep sentences short. Use active voice. Do not use contractions or semicolons. Use `need` instead of `require`.

## Agent skills

### Issue tracker

The repo tracks issues as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The repo uses the default five-label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

The repo uses a single-context layout. See `docs/agents/domain.md`.
