# catalyst-v2

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions, and the server bridge.
- `packages/core` - business modules, persistence adapters, and Effect services.
- `packages/db` - Prisma schema, migrations, and the generated client.
- `packages/auth` - Better Auth configuration.
- `tsconfig.base.json` - shared TypeScript compiler options.

## Architecture

The app uses a modular monolith with vertical slices. Each module has a domain layer, an application layer, a persistence layer, and a contract. Presentation lives in `apps/web`. The database layer lives in `packages/db`. A module exposes only its `*.public.ts` facade to other modules. Read `docs/adr/0002-six-layer-slices.md` before you change a module boundary.

## Effect first

Always use Effect TS. Do not write plain TypeScript when Effect can do the job.

- Use Effect services, Layers, and `Effect.gen` for business logic.
- Use Effect Schema for validation and decoding.
- Use `Effect`, `Result`, and `Option` for fallible or absent values. Do not throw.
- Use Effect for concurrency, retries, scheduling, and resource handling.
- Use plain TypeScript only for small pure helpers or framework signatures where Effect adds no value.

## Error handling

Do not use `try` and `catch` in server code. Use Effect for fallible work. Use `runServerEffect` when the handler must branch on failure. Browser code uses `settle`. Oxlint enforces this rule as `catalyst/no-try`.

## Standing product and admin UI defaults

These rules are settled behavior. Apply them without asking again.

### Mutation feedback

- Choose feedback by action kind. A redirect after success uses a toast. A result that is already visible on the page uses an in-place confirmation. A destructive action uses a confirm dialog plus a toast. A bulk or import result uses a persistent inline alert. A form error uses an inline alert and field errors. Sign-out needs no toast. Never toast every action. Never leave a mutation silent. Do not bring back the top flash banner for action outcomes.
- Feedback shows the consequence. Create shows the new record and its key values. Update shows a field-by-field old to new diff of changed fields only. Delete or archive names the entity and states what happened. Give multi-field changes a readable summary surface, not only a transient toast. Never show a bare Saved or Created message.
- Humanize errors at the presentation boundary. Map schema decode failures to field-level sentences and status 400. Map persistence or unknown failures to a plain message and log the original error on the server. Never render schema paths, enum literals, constraint codes, SQL, stack traces, or undefined in the UI.

### Forms

- Label every optional input with (optional), including GET filters and conditional dialog fields.
- Show pending feedback on every admin POST submit. Disable the submit, set aria-busy, use a gerund label, and clear the state on every outcome.
- Pass items to Select.Root so a closed trigger shows a label, not a raw value. Icon-only filter triggers are the exception. Their tooltip and aria-label carry the value.
- Client Svelte code must not value-import a core server facade. Use the pure `*.client` entry point for browser helpers. Type-only facade imports are fine.

## Commands

Use bun for every command.

- `bun run dev` - start the app. It starts the local database first.
- `bun run check` - the one check command. It auto-formats and auto-fixes lint with `effect-tsgo vp check --fix`, then runs the native element check, the ui-barrel check, the color check, and `bun run typecheck`. Formatting and fixable lint errors are fixed in place. Only errors with no safe fix remain.
- `bun run check:svelte-tags` - run the native element check alone.
- `bun run typecheck` - run TypeScript checks in every package and Svelte checks. Included in `bun run check`.
- `bun run prepare:worktree` - install dependencies and generate local files in a fresh worktree.
- `bun run test:unit -- --run --project unit` - run the unit suite.
- `bun run test:unit -- --run --project component` - run Svelte component tests in jsdom.
- `bunx vp test --project integration` - run integration tests against per-worker test databases.
- `bun run test:e2e:local <spec>` - run one e2e spec locally against the Vite dev server.
- `bun run db:generate` - generate the Prisma client.
- `bun run db:migrate` - create and apply a migration.
- `bun run db:seed` - load the seed data into the local database.
- `bun run auth:generate` - regenerate the Better Auth schema.

In a fresh worktree, run `bun run prepare:worktree` before checks, builds, or tests.

Lint and format config lives in the `lint` and `fmt` blocks in the root `vite.config.ts`. Keep `oxlint/plugins/**` in place. The `@effect/tsgo` patch in the `prepare` script stays as it is. Do not change tsgo. Run `vp check` and `vp lint` through `effect-tsgo vp ...` (the `check`, `lint`, and `fix` scripts already do this) so the patched Effect rules load.

## Documentation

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

Drive the app with `bunx playwright-cli` when you check the app yourself.

The committed Playwright suite is the smoke spec in `apps/web/test/e2e/`. Run only the spec that covers the change locally. Do not run the full suite for local changes. The e2e setup derives its database name from the checkout path, so two worktrees can run at the same time. Never point Playwright at the development database.

## shadcn-svelte

This project uses Svelte and shadcn-svelte. Components live in
`apps/web/src/lib/components/ui/<part>/`. Import parts from the part
index file, for example `#lib/components/ui/button/index.js`.

Check the live catalog at `/design-system` before you build or fix UI.

## Commits

Several agents work in this repository at the same time. Stage the paths you changed. Do not commit the whole tree.

The pre-commit hook runs `bun run check`. Run `bun run hooks:install` to install it.

## Writing

Use simplified technical English. Keep sentences short. Use active voice. Do not use contractions or semicolons.

## Agent skills

### Issue tracker

The repo tracks issues as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The repo uses the default five-label vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Use the root `GLOSSARY.md` for current domain terms and `docs/plans/cross-portal-workflows.md` for planned handoffs. The glossary in `docs/requirements/` is historical. Check source code for implemented behavior.

### Comments

Do not add comments to hand-written source. Generated files are exempt.
