# catalyst-v2

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions, and the server bridge.
- `packages/core` - business modules, persistence adapters, and Effect services.
- `packages/db` - Prisma schema, migrations, and the generated client.
- `packages/auth` - Better Auth configuration.
- `tsconfig.base.json` - shared TypeScript compiler options.

## Architecture

The app uses a modular monolith with vertical slices. Each module has a domain layer, an application layer, a persistence layer, and a contract. Presentation lives in `apps/web`. The database layer lives in `packages/db`. A module exposes only its `*.public.ts` facade to other modules. Read `docs/project-structure.md` and `docs/adr/0002-six-layer-slices.md` before you change a module boundary.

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
- `bun run check` - run Ultracite, the native element check, and the ui-barrel check.
- `bun run check:svelte-tags` - run the native element check alone.
- `bun run check-types` - run Turborepo TypeScript checks and Svelte checks.
- `bun run prepare:worktree` - install dependencies and generate local files in a fresh worktree.
- `bun run test:unit -- --run --project unit` - run the unit suite.
- `bunx vitest run --project integration` - run integration tests against per-worker test databases.
- `bun run test:e2e:local <spec>` - run one e2e spec locally against the Vite dev server.
- `bun run db:generate` - generate the Prisma client.
- `bun run db:migrate` - create and apply a migration.
- `bun run db:seed` - load the seed data into the local database.
- `bun run auth:generate` - regenerate the Better Auth schema.

In a fresh worktree, run `bun run prepare:worktree` before checks, builds, or tests.

Keep `oxlint.config.ts`, `oxfmt.config.ts`, and `oxlint/plugins/**` in place. Delete them only when the user explicitly asks.

## Documentation

- `docs/project-structure.md` - the current tree, the core slices, and the layer map.
- `docs/adr/` - architecture decision records. ADR 0002 covers the six layers. ADR 0001 covers schema sync. ADR 0003 covers the design system.
- `docs/requirements/` - frozen finalized specs. Treat them as historical input, not as a description of this branch.
- `README.md` - setup, checks, and environment notes.

Treat source code as the source of truth when you read a document. Check the code before you rely on a description that may be stale.

- Read `docs/agents/dev-login.md` for the seed accounts when you check the app in a browser.

## Testing

Test boilerplate lives in `apps/web/test/`. The integration setup in `apps/web/test/integration/global-setup.ts` creates one migrated template database and clones it per Vitest worker. Name integration tests `<name>.integration.test.ts`.

The e2e setup in `apps/web/test/e2e/` creates a guarded `catalyst_e2e_` database, runs migrations, starts a storage stub, and serves the app with the Vite dev server. Name e2e tests `<name>.e2e.spec.ts`. The `catalyst-test-naming/test-file-naming` lint rule enforces both names on real test files. Support files stay exempt.

Prefer integration tests for use case behaviour and the real transport for browser behaviour when you add tests. Write unit tests for pure logic or for a subtle invariant pin. Unit tests live next to the code as `*.test.ts` files.

## Browser checks

Drive the app with the `agent-browser` CLI or its MCP tools when you check the app yourself. Do not use `playwright-cli` for an agent check.

The committed Playwright suite is the smoke spec in `apps/web/test/e2e/`. Run only the spec that covers the change locally. Do not run the full suite for local changes. The e2e setup derives its database name from the checkout path, so two worktrees can run at the same time. Never point Playwright at the development database.

## ui-sdk

Before you use ui-sdk, follow the `ui-sdk` skill if it is installed. Read `apps/web/node_modules/@ui-sdk/svelte/docs/llms.txt`.

To build a new component, also search `apps/web/node_modules/@ui-sdk/svelte/docs/core.md` by heading. Read `apps/web/node_modules/@ui-sdk/svelte/docs/rendering.md`.

## Commits

Several agents work in this repository at the same time. Stage the paths you changed. Do not commit the whole tree.

The pre-commit hook runs `bun run check` and `bun run check-types`. Run `bun run hooks:install` to install it.

## Writing

Use simplified technical English. Keep sentences short. Use active voice. Do not use contractions or semicolons.

## Agent skills

### Issue tracker

The repo tracks issues as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The repo uses the default five-label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Domain terms live in `docs/requirements/GLOSSARY.md`. Treat source code as the source of truth when the glossary and the code differ.

### Comments

Do not add comments to hand-written source. Generated files are exempt.
