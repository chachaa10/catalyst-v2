---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# catalyst-v2

## Repository map

- `apps/web` - SvelteKit presentation, routes, form actions and the server bridge.
- `packages/core` - business modules, persistence adapters and Effect services.
- `packages/db` - Prisma schema, migrations and the generated client.
- `packages/auth` - Better Auth configuration.
- `tsconfig.base.json` - shared TypeScript compiler options.

## Architecture

The app is a modular monolith with vertical slices. Each module has domain, application, persistence and contract layers. Presentation lives in `apps/web`. The database layer lives in `packages/db`. Modules expose only their `*.public.ts` facade. Read [ADR 0002](docs/adr/0002-six-layer-slices.md) before changing a module boundary.

ArchUnitTS tests in `packages/core/test/architecture.test.ts` enforce package, slice and web transport boundaries. `apps/web/test/frontend-architecture.test.ts` enforces frontend shell, shared UI, navigation and role layout boundaries. Both run in the test suite and with `bun run check:architecture`. Fix the code when a rule fails. Change a rule only when the task includes that decision.

## Effect first

Always use Effect TS.

- Use Effect services, Layers and `Effect.gen` for business logic.
- Use Effect Schema for validation and decoding.
- Use `Effect`, `Result` and `Option` for fallible or absent values. Do not throw.
- Use Effect for concurrency, retries, scheduling and resource handling.
- Use plain TypeScript only for small pure helpers or framework signatures where Effect adds no value.

## Error handling

Server code uses Effect for fallible work and `runServerEffect` when a handler must branch on failure. Browser code uses `settle`. Oxlint enforces `catalyst/no-try`.

## Standing product and admin UI defaults

These rules are settled behavior. Apply them without asking.

### Mutation feedback

- Match feedback to the action. Redirect after success: toast. Result already visible: in-place confirmation. Destructive action: confirm dialog and toast. Bulk or import result: persistent inline alert. Form error: inline alert and field errors. Sign-out: no toast. Never leave a mutation silent. Never bring back the top flash banner for action outcomes.
- State the consequence. Create names the new record and its key values. Update shows a field-by-field old-to-new diff of changed fields. Delete or archive names the entity and what happened. Give multi-field changes a readable summary. Never show a bare Saved or Created message.
- Humanize errors at the presentation boundary. Map schema decode failures to field-level sentences and status 400. Map persistence or unknown failures to one plain message and log the original error on the server. Never render schema paths, enum literals, constraint codes, SQL, stack traces or undefined.

### Forms

- Label every optional input with (optional), including GET filters and conditional dialog fields.
- Every admin POST submit shows pending feedback. Disable the submit, set aria-busy, use a gerund label and clear the state on every outcome.
- Pass items to Select.Root so a closed trigger shows a label, not a raw value. Icon-only filter triggers carry the value in tooltip and aria-label.
- Client Svelte code must not value-import a core server facade. Use pure `*.client` entry points for browser helpers. Type-only facade imports are fine.

### Loading and streaming

- Route pages use the shared pending boundary in the layout shells and the shared `PageSkeleton`. Use shadcn `Skeleton` for known layouts. Use `Spinner` inside controls and short waits.
- Page server loads return a `deferred` promise for page-specific data. Guards, validation, redirects and HTTP error checks await before the deferred work. Page components read the value once with `const loaded = $derived(await data.deferred)`.
- Keep deferred payloads plain and serializable. Map Effect failures to plain values inside the promise. Keep cookies, flash writes, headers, redirects and HTTP errors outside the deferred work.
- Pages whose awaited query decides a redirect or a 4xx/5xx status keep that query awaited so response status stays correct. They use the shared navigation skeleton.
- Skeleton wrappers carry `role="status"`, `aria-busy="true"` and an sr-only label. Use design tokens and `motion-safe:` animation.
- Read the [loading and streaming reference](.agents/skills/catalyst-ui-ux/references/loading-and-streaming.md) for the loader, component, skeleton and test contracts.
- Component tests use `renderAsync` from `apps/web/test/component/render-async.ts` or `@test/component/render-async.ts` because pages render after a microtask.

## Commands

Use bun for every command. Run `bun run prepare:worktree` in a fresh worktree before checks, builds or tests. See `package.json` for the full script list.

- `bun run dev` - start the local database and app.
- `bun run check` - run `check:fast`, `typecheck` and `check:architecture`.
- `bun run check:fast` - format and auto-fix lint via `effect-tsgo vp check --fix`, then run Svelte, native element, ui-barrel, color, frontend architecture and role coverage checks.
- `bun run test:unit -- --project unit` / `--project component` - unit and jsdom suites.
- `bunx vp test --project integration` - integration tests without module mocks, isolation off, per-worker databases.
- `bunx vp test --project integration-mocked` - mocked integration tests with isolation on. Keep `mockedIntegrationTests` in `vitest.config.ts` in sync with tests that call `vi.mock`, `vi.hoisted`, `vi.doMock` or `vi.spyOn`.
- `bun run test:e2e:local <spec>` - one e2e spec against the Vite dev server.
- `bun run test:e2e:review` - two-worker cross-feature e2e group with no retries.
- `bun run deploy:setup` / `deploy:prod` / `env:production` - link the Vercel project, sync production environment values and deploy production.
- `bun run db:generate` / `db:migrate` / `db:seed:many` / `db:seed:minimum` / `db:seed:minimum:prod` / `db:seed:many:prod` / `auth:generate` - Prisma and Better Auth migrations, seed and generators. `db:seed` aliases `db:seed:many` and `db:seed:prod` aliases `db:seed:minimum:prod`. Every seed clears existing public data before loading fresh data; Admin handover does not clear data. Production seed commands require typed `yes` confirmation.
- `bun run check:architecture`, `check:frontend-architecture`, `check:role-coverage`, `check:svelte-tags`, `typecheck` - targeted checks.

Lint and format config lives in the `lint` and `fmt` blocks in root `vite.config.ts`. Keep `oxlint/plugins/**`. Keep the `@effect/tsgo` patch and do not change tsgo. Run `vp check` and `vp lint` through `effect-tsgo vp ...` so the patched Effect rules load.

The `run.tasks` block in root `vite.config.ts` caches `db:generate`, `typecheck` and `build` from explicit inputs. Keep `cacheInputs` in sync with every source or config directory that affects them. Exclude runtime logs, generated output and build artifacts. CI restores the task cache and uses a fixed placeholder Varlock key outside production. Production deploys build without the cache.

## Documentation and implementation tracking

1. Find the phase and work package in the [implementation checklist](IMPLEMENTATION_CHECKLIST.md). Check dependencies and exit criteria in the [roadmap](docs/specification/IMPLEMENTATION_ROADMAP.md).
2. Read the [shared specification](docs/specification/SYSTEM_OVERVIEW.md) and the affected [role plans](README.md#implementation-status). The [decision register](docs/specification/DECISION_REGISTER.md) resolves conflicts with older interviews. BSIS evidence IDs and recruitment decision IDs are separate.
3. Verify current behavior in source, migrations and tests. [Project status](PROJECT_STATUS.md) is a dated inventory. Keep existing routes and legacy identifiers separate from approved permissions.
4. For cross-role changes, trace the initiating action, recipient visibility, server authorization, notifications and resulting records. Test denied direct requests, files and exports on internal and external paths.
5. Keep the checklist two levels deep. Preserve phase and package IDs. Link passing evidence to each completed package. Keep partial work unchecked and record outstanding checks in the role gap tracker. Mark a phase complete only when all its packages pass.
6. Change the owning shared rule and affected portal docs together when a decision changes. Planning checks do not mark implementation complete.

Use [ADR 0001](docs/adr/0001-incremental-schema-sync.md) for schema changes, [ADR 0002](docs/adr/0002-six-layer-slices.md) for module boundaries and [ADR 0003](docs/adr/0003-design-system.md) for UI. Read the [sign-in guide](docs/agents/dev-login.md) for local browser checks.

Historical requirements are background. Keep the applicable [security and quality requirements](docs/requirements/Catalyst-Non-Functional-Requirements-v2.md) in scope. Do not publish stale policy drafts. Use synthetic student records for tests.

## Testing

Test boilerplate lives in `apps/web/test/`. Integration setup in `apps/web/test/integration/global-setup.ts` creates one migrated template database and clones it per Vitest worker. Name integration tests `<name>.integration.test.ts`. The `integration` project runs mocks-free tests with isolation off. The `integration-mocked` project runs the files in `mockedIntegrationTests` with isolation on.

The e2e setup in `apps/web/test/e2e/` creates a guarded `catalyst_e2e_` database, runs migrations and serves the app with the Vite dev server. Name e2e tests `<name>.e2e.spec.ts`. The `catalyst-test-naming/test-file-naming` lint rule enforces both names. Support files are exempt.

Prefer integration tests for use case behavior and the real transport for browser behavior. Write unit tests for pure logic or subtle invariants next to the code as `*.test.ts`.

## Browser checks

Drive the app with `bunx playwright-cli`. Find specs in `apps/web/test/e2e/` and run only the spec for your change locally. The e2e setup names its database from the checkout path, so two worktrees can run at once. Never point Playwright at the development database.

Credential-mutating specs carry `@admin-credential` and run last in the one-worker `admin-credential` project. Leave the tag off ordinary specs. CI sets `E2E_CREDENTIAL_TESTS=off` on role shards and `only` on the credential job. Leave it unset locally. Run `bun run check:role-coverage` after adding or retagging a browser spec. Run `bun run test:e2e:review` before merging changes to shared Admin flows or browser fixtures. Set `E2E_PORT` if the default port is busy.

Playwright traces stay under `test-results`. The e2e dev server log is `.pi/logs/e2e-dev-server.log`.

## shadcn-svelte

This project uses Svelte and shadcn-svelte. Components live in `apps/web/src/lib/components/ui/<part>/`. Import parts from the part index file, for example `#lib/components/ui/button/index.js`. Check the live catalog at `/design-system` before building or fixing UI.

## Commits

Several agents work in this repository at once. Stage only the paths you changed. Check active hooks before relying on automatic validation. See [Commands](#commands) for manual checks.

## Writing

Use simplified technical English. Keep sentences short. Use active voice. Do not use contractions or semicolons.

## Agent skills

### Issue tracker and triage

The repo tracks issues as GitHub issues. See `docs/agents/issue-tracker.md` for issue operations and the five triage labels.

### Domain docs

Use root `GLOSSARY.md` for current domain terms and `docs/plans/cross-portal-workflows.md` for planned handoffs. Check source code for implemented behavior.

### Comments

Do not add comments to hand-written source. Generated files are exempt.
