# catalyst-v2

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions, and the server bridge.
- `packages/core` - business modules, persistence adapters, and Effect services.
- `packages/db` - Prisma schema, migrations, and the generated client.
- `packages/auth` - Better Auth configuration.
- `tsconfig.base.json` - shared TypeScript compiler options.

## Architecture

The app uses a modular monolith with vertical slices. Each module has a domain layer, an application layer, a persistence layer, and a contract. Presentation lives in `apps/web`. The database layer lives in `packages/db`. A module exposes only its `*.public.ts` facade to other modules. Read `docs/adr/0002-six-layer-slices.md` before you change a module boundary.

Architecture tests (ArchUnitTS) in `packages/core/test/architecture.test.ts` encode these boundaries and the strict dependency rules between packages, slices, and web transport. They run with the normal test suite and with `bun run check:architecture`. If a rule fails, change the code to satisfy it. Change or loosen a rule only when the task includes that decision.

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
- `bun run check` - the one check command. It runs `bun run check:fast`, `bun run typecheck`, and `bun run check:architecture`.
- `bun run check:fast` - auto-format and auto-fix lint with `effect-tsgo vp check --fix`, then run the Svelte lint, native element, ui-barrel, color, and role coverage checks. Formatting and fixable lint errors are fixed in place. Only errors with no safe fix remain.
- `bun run check:role-coverage` - verify that every browser test runs once across role shards and credential journeys, that role and cross-role areas stay covered, and that mocked integration tests keep module isolation.
- `bun run check:architecture` - run the ArchUnitTS architecture rules alone.
- `bun run check:worker-size` - build the Worker and enforce the Cloudflare limits.
- `bun run check:worker-size:prod` - build without the Vite Task cache and enforce the Cloudflare limits for production deploy.
- `bun run check:svelte-tags` - run the native element check alone.
- `bun run typecheck` - run TypeScript checks in every package and Svelte checks. Included in `bun run check`.
- `bun run prepare:worktree` - install dependencies and generate local files in a fresh worktree.
- `bun run test:unit -- --run --project unit` - run the unit suite.
- `bun run test:unit -- --run --project component` - run Svelte component tests in jsdom.
- `bunx vp test --project integration` - run integration tests that do not use module mocks against per-worker test databases, with module isolation off for speed.
- `bunx vp test --project integration-mocked` - run integration tests that use module mocks with module isolation on. Keep this list in `vitest.config.ts` in sync with the tests that call `vi.mock`, `vi.hoisted`, `vi.doMock`, or `vi.spyOn`.
- `bun run test:e2e:local <spec>` - run one e2e spec locally against the Vite dev server.
- `bun run test:e2e:review` - run the two-worker cross-feature e2e group with no retries.
- `bun run db:generate` - generate the Prisma client.
- `bun run db:migrate` - create and apply a migration.
- `bun run db:seed` - load the seed data into the local database.
- `bun run auth:generate` - regenerate the Better Auth schema.

In a fresh worktree, run `bun run prepare:worktree` before checks, builds, or tests.

Lint and format config lives in the `lint` and `fmt` blocks in the root `vite.config.ts`. Keep `oxlint/plugins/**` in place. The `@effect/tsgo` patch in the `prepare` script stays as it is. Do not change tsgo. Run `vp check` and `vp lint` through `effect-tsgo vp ...` (the `check`, `lint`, and `fix` scripts already do this) so the patched Effect rules load.

The `run.tasks` block in the root `vite.config.ts` caches `db:generate`, `typecheck`, and `build` with explicit source inputs. Keep `cacheInputs` in sync with every source or config directory that affects those commands. Runtime logs, generated output, and build artifacts stay excluded so they cannot cause false cache hits or misses. CI restores the Vite Task cache and uses a fixed placeholder Varlock key for non-production jobs. The production deploy builds without the task cache.

## Documentation and implementation tracking

1. Find the relevant phase and work package in the [implementation checklist](IMPLEMENTATION_CHECKLIST.md). Check dependencies and exit criteria in the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md).
2. Read the [shared specification](docs/specification/SYSTEM_OVERVIEW.md) and the affected [role plans, work breakdowns and gaps](README.md#implementation-status). For conflicts with older interviews, follow the [audit register](docs/specification/DECISION_REGISTER.md). BSIS evidence IDs and recruitment decision IDs are separate.
3. Verify current behavior in source, migrations and tests. Treat [project status](PROJECT_STATUS.md) as a dated inventory. Keep existing routes and legacy identifiers separate from approved role permissions.
4. For a cross-role change, trace the initiating action, recipient visibility, server authorization, notifications and resulting records. Check denied access through direct requests, files and exports. Test both internal and external paths where applicable.
5. Keep the checklist two levels deep. Preserve phase and package IDs. Link passing evidence to each completed package. Keep partial work unchecked and record outstanding checks in the role gap tracker. Mark a phase complete only after all its packages pass.
6. Update the owning shared rule and affected portal documents together when a decision changes. Do not mark implementation complete from planning or documentation checks.

Use [ADR 0001](docs/adr/0001-incremental-schema-sync.md) for schema changes, [ADR 0002](docs/adr/0002-six-layer-slices.md) for module boundaries and [ADR 0003](docs/adr/0003-design-system.md) for UI. Read the [development sign-in guide](docs/agents/dev-login.md) for local browser checks.

Historical requirements provide background. Keep applicable [security and quality requirements](docs/requirements/Catalyst-Non-Functional-Requirements-v2.md) in scope. Do not publish stale policy drafts or seed real student records for testing.

## Testing

Test boilerplate lives in `apps/web/test/`. The integration setup in `apps/web/test/integration/global-setup.ts` creates one migrated template database and clones it per Vitest worker. Name integration tests `<name>.integration.test.ts`. The `integration` Vitest project runs tests that do not use module mocks with isolation off. The `integration-mocked` project runs the files listed in `mockedIntegrationTests` in `vitest.config.ts` with isolation on.

The e2e setup in `apps/web/test/e2e/` creates a guarded `catalyst_e2e_` database, runs migrations, and serves the app with the Vite dev server and emulated Cloudflare bindings. Name e2e tests `<name>.e2e.spec.ts`. The `catalyst-test-naming/test-file-naming` lint rule enforces both names on real test files. Support files stay exempt.

Prefer integration tests for use case behaviour and the real transport for browser behaviour when you add tests. Write unit tests for pure logic or for a subtle invariant pin. Unit tests live next to the code as `*.test.ts` files.

## Browser checks

Drive the app with `bunx playwright-cli` when you check the app yourself.

Find the relevant Playwright specs in `apps/web/test/e2e/`. Run only the spec that covers the change locally. Do not run the full suite for local changes. The e2e setup derives its database name from the checkout path, so two worktrees can run at the same time. Never point Playwright at the development database.

Credential-mutating specs carry the `@admin-credential` tag. Playwright runs them after the other specs in the one-worker `admin-credential` project. Leave this tag off ordinary specs so they can run in parallel. CI sets `E2E_CREDENTIAL_TESTS=off` on role shards and `E2E_CREDENTIAL_TESTS=only` on the dedicated credential job. Leave the variable unset for local runs. Run `bun run check:role-coverage` after you add or retag a browser spec. Run `bun run test:e2e:review` before merging a change that touches shared Admin flows or browser fixtures. Set `E2E_PORT` if the default port is in use.

Browser failures keep Playwright traces under `test-results`. The e2e dev server writes its log to `.pi/logs/e2e-dev-server.log`.

## shadcn-svelte

This project uses Svelte and shadcn-svelte. Components live in
`apps/web/src/lib/components/ui/<part>/`. Import parts from the part
index file, for example `#lib/components/ui/button/index.js`.

Check the live catalog at `/design-system` before you build or fix UI.

## Commits

Several agents work in this repository at the same time. Stage the paths you changed. Do not commit the whole tree.

Check the active hooks before relying on automatic validation. See [commands](#commands) for manual checks.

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
