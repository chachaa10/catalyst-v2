# catalyst-v2

Agent instructions for this repository. Read this file and `docs/README.md` before you change code.

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions, and the server bridge.
- `packages/core` - business modules, persistence adapters, and Effect services.
- `packages/db` - Prisma schema, migrations, and the generated client.
- `packages/auth` - Better Auth configuration.
- `tsconfig.base.json` - shared TypeScript compiler options.

## Architecture

The app uses a modular monolith with vertical slices. Each module has a domain layer, an application layer, a persistence layer, and a contract. Presentation lives in `apps/web`. The database layer lives in `packages/db`. A module exposes only its `*.public.ts` facade to other modules. Read `docs/architecture.md` before you change a module boundary.

The identity module is the reference slice. Read `packages/core/src/modules/identity/README.md`.

## Effect first

Always use Effect TS. Do not write plain TypeScript when Effect can do the job.

- Use Effect services, Layers, and `Effect.gen` for business logic.
- Use Effect Schema for validation and decoding. Do not add Zod.
- Use `Effect`, `Result`, and `Option` for fallible or absent values. Do not throw.
- Use Effect for concurrency, retries, scheduling, and resource handling.
- Use plain TypeScript only for small pure helpers or framework signatures where Effect adds no value.

## Error handling

Do not use `try` and `catch` in server code. Use Effect for fallible work. Use `runServerEffect` when the handler must branch on failure. Browser code uses `settle`. Oxlint enforces this rule as `catalyst/no-try`.

## Commands

- `bun run dev` - start the app. It starts the local database first.
- `bun run check` - run Oxlint, Oxfmt, and the native element check.
- `bun run check:svelte-tags` - run the native element check alone.
- `bun run check-types` - run Bun TypeScript checks and Svelte checks.
- `bun run prepare:worktree` - install dependencies and generate local files in a fresh worktree.
- `bun run test:unit` - run the unit suite.
- `bun run test:e2e` - run the full Playwright suite in CI only.
- `bun run db:generate` - generate the Prisma client.
- `bun run db:migrate` - create and apply a migration.
- `bun run db:seed` - load the seed data into the local database.
- `bun run auth:generate` - regenerate the Better Auth schema.

In a fresh worktree, run `bun run prepare:worktree` before checks, builds, or tests.

Keep `oxlint.config.ts`, `oxfmt.config.ts`, and `oxlint/plugins/**` in place. Delete them only when the user explicitly asks.

## Documentation

`docs/README.md` indexes every document.

Treat source code as the source of truth when you read a document. Check the code before you rely on a description that may be stale.

- Read `docs/agents/toolchain.md` before you change TypeScript versions or web check scripts.
- Read `docs/agents/dev-login.md` for the seed account when you check the app in a browser.

## Testing

Integration tests and e2e tests are a must. Write unit tests only when necessary, for pure logic that integration cannot reach well or for a subtle invariant pin. Prefer the existing in-memory harness for use case integration tests. Prefer the real transport for e2e tests.

## Browser checks

Drive the app with the `agent-browser` CLI or its MCP tools when you check the app yourself. Do not use `playwright-cli` for an agent check.

The Playwright suite in `apps/web/test/e2e` is the committed end-to-end test. It stays. CI runs the full suite with `bun run test:e2e`. Do not run the full suite for local changes. Run only the Playwright test that covers the change. Use a unique database in the local Docker Postgres container.

## ui-sdk

Before you use ui-sdk, follow the `ui-sdk` skill if it is installed. Read `node_modules/@ui-sdk/svelte/docs/llms.txt`.

To build a new component, also search `node_modules/@ui-sdk/svelte/docs/core.md` by heading. Read `node_modules/@ui-sdk/svelte/docs/rendering.md`.

## Commits

Several agents work in this repository at the same time. Stage the paths you changed. Do not commit the whole tree.

The pre-commit hook runs `bun run check` and `bun run check-types`. Run `bun run hooks:install` to install it.

## Contents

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

## Coding standards

Read `CODING_STANDARDS.md` during review. Mechanical rules live in `oxlint.config.ts`, `oxfmt.config.ts`, and `oxlint/plugins/**`.

Do not add comments to hand-written source. Generated files are exempt.
