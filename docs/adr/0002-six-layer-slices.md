# ADR 0002: Six layers inside vertical slices, Effect throughout

- **Status:** Accepted (architecture grilling, 2026-12-11); amended 2026-12-20 for portal transport and presentation model shape; amended 2026-12-27 for authenticated binary downloads
- **Status note:** `refs/effect.md`, `docs/architecture.md`, the `routes/api`
  endpoints, the in-memory test harness, and the Playwright e2e suite named
  below have since been removed from this branch. The decisions stand. Read
  current locations in the repository tree. A minimal integration
  and e2e boilerplate now lives in `apps/web/test/`.
- **Context:** The UI was removed from this branch (`refactor/web` services-only
  state: `packages/core` slices, `apps/web/src/lib/server` bridge, surviving
  `routes/api` endpoints at acceptance). The rebuild needs a presentation architecture, and
  the repo's `AGENTS.md` now mandates Effect TS throughout. This ADR settles
  how the six-layer model composes with the existing slice structure before
  any rebuild code is written.

## Decision

The six layers are the **internal structure of each vertical slice**, not a
repo-wide horizontal tree. All server-side code — Domain, Application,
Infrastructure, Transport — is Effect TS without exception; the browser is
the only non-Effect zone. Slices in `packages/core` keep their
`domain/` + `application/` + `persistence/` shape; the web rebuild gets
per-feature Passive View and Presentation Model folders. From outside in:

1. **Passive View** — dumb `.svelte` components: HTML, CSS, props, callbacks.
   No store imports, no Effect, no fetching. Ephemeral UI state (open/closed,
   focus, in-progress typing) may live in the component; anything derived,
   shared, fetched, or business-meaningful lives in the Presentation Model.
   A component needing logic beyond display is a smell — the logic moves out.
2. **Presentation Model** — per-feature reactive state and interaction logic
   under `lib/features/<name>/`. The default shape is thin view components
   beside plain helper modules for derived values, filters and display
   mapping, as the student workspace does. A runes class (`.svelte.ts`) is
   allowed when one page must coordinate state across three or more sibling
   components and the callback props stop being readable. Routes stay thin
   composition only. No external store library. Every transport call is consumed as a Result (`settle`'s
   `Settled<T>`): the model branches on ok/error, maps errors into display
   state, and never lets a throw cross into the view. Root providers (Effect runtime/Layers, session actor, feature
   flags) are composed once at the app root via Svelte context; a feature may
   add its own provider only when it owns scoped services.
3. **Transport Boundary** — SvelteKit server loads serve portal reads and
   named form actions serve interactive portal submissions. `+server.ts`
   endpoints survive only for external/machine consumers (webhooks, Neon
   functions, health) and for authenticated binary file downloads.
   Authenticated binary downloads may use a scoped `+server.ts` GET route only
   when it resolves the session actor, calls an authorized read use case, and
   streams the returned file. It makes no access decision and holds no policy.
   Remote functions stay limited to the two existing
   modules (`design-system/catalog.remote.ts` and
   `routes/terms-and-conditions/terms-acknowledgement.remote.ts`); no new
   remote function module is added while the feature is experimental. Transport does exactly three things: resolve the
   session actor, decode input against the slice contract (Effect Schema),
   call the use case, and map the result. It makes no access decisions and
   holds no policy. Authorization (role + record scope, via domain policy)
   happens in the use case — a use case never trusts that its caller checked.
4. **Application Use Cases** — per-slice `application/` layers orchestrate
   commands and queries through ports, compose services in
   `packages/core/src/layers.ts`, and **own the transaction boundary**: a
   top-level command and its audit row commit together; side effects
   (email, notifications) go through the `jobs` table after commit.
   Cross-module writes participate via the owning module's port/facade
   inside the same transaction — no adapter-level cross-module exceptions
   (the applications-adapter exception is named debt for the Phase 5 rewrite).
   Transactions propagate as an Effect service (a scoped `Tx` Layer holding
   the transaction client), never as handles threaded through port signatures.
5. **Domain** — business rules and invariants, Effect throughout: domain
   functions return `Effect<Out, DomainError>` with errors as
   `Data.TaggedError` unions, and synchronous computation stays synchronous
   inside `Effect.gen` — no gratuitous `Effect.sync` wrapping, no async
   without a port. Domain imports no Prisma, SvelteKit, or other-module
   internals. Tests run domain code via `runSync`/`runPromise`.
6. **Infrastructure** — concrete implementations behind ports, staying in
   each slice's `persistence/` folder (Prisma adapters map rows to domain
   values or read models). `packages/db` remains schema, migrations, and
   generated client only — never a home for business adapters. Generated
   Prisma types never escape into public results.

### Domain effect boundary

The original wording said domain functions return `Effect<Out, DomainError>`.
Pure decision helpers are an allowed exception. A deterministic helper that
maps facts to a typed code, reason, or problem record stays synchronous. It
has no failure channel and no port. A domain operation that can fail or needs
a port still returns `Effect<Out, DomainError>` with a tagged error union.
Callers lift pure results into the Effect model at the application boundary.
This keeps one typed-error vocabulary wherever an error can occur without
wrapping rule evaluation in gratuitous Effect ceremony.

Contracts (`*.contract.ts` per slice) are the wire DTOs: Effect Schema
defines `Encoded` (wire) and `Type` (decoded); transport decodes, use cases
consume the decoded type, and Presentation Models share only contract types —
never domain entities or persistence rows.

The browser seam: Presentation Models and helper modules call the transport
with plain async/await through the existing `settle` bridge and treat every
outcome as a `Settled<T>` Result — typed errors become display state, never
exceptions in browser code. Effect programs execute server-side only; browser
code may carry Effect *types* as plain data but never imports the server
runtime.

Enforcement is mechanical, not review-only: package export maps
(`*.public.ts` facades) plus oxlint import restrictions per layer (Domain →
no Prisma/SvelteKit/internals; Application → no concrete adapters;
components → no stores/Effect/`lib/server`). New `catalyst/*` lint rules are
added only where stock config cannot express a boundary.

Testing is integration-first. Integration tests (use cases against fake
ports via the existing in-memory harness, persistence adapters against a
test database) and e2e tests through the real transport (server loads,
named form actions, routes) are a must for slice behaviour. Unit tests are the
exception, written only when necessary: pure domain logic whose cases are
impractical to reach through integration, or a regression pin for a subtle
invariant. Presentation Models are covered through e2e flows, with a fake
transport only where a flow cannot run e2e. A Passive View needing a logic
test still means logic leaked into the view. The harness and suite named
here were removed after acceptance. A minimal boilerplate now exists in
`apps/web/test/` (integration global setup plus a smoke e2e spec).

## Considered options

- **Horizontal layers repo-wide** — rejected: recreates the cross-slice
  coupling the vertical slices removed; roles sharing use cases is the point
  of the current structure.
- **Effect-free Domain** (pure sync functions, `Result` values, Effect only
  from Application up) — rejected for fallible domain operations in favour of
  one error model everywhere: `Effect<Out, DomainError>` signatures from Domain
  outward. Pure decision helpers remain synchronous under the clarification
  above. The cost is `runSync` ceremony in domain tests for fallible rules; the
  gain is a single typed-error vocabulary across all layers and no
  lift/translate step at the application boundary.
- **Effect Atom for presentation state** — rejected for the rebuild: runes
  classes do the same job with no new dependency and no Effect runtime in the
  browser.
- **Explicit transaction handles through port calls** — rejected: signature
  pollution in every port and a forgettable obligation; a scoped `Tx`
  service makes joining the transaction the default.
- **Unit-heavy test pyramid** — rejected: integration and e2e coverage is
  a must because the risk lives at the seams (ports, transactions,
  transport). Unit tests remain available by exception, not by default.
- **Remote functions as canonical transport** — rejected: the feature is
  experimental with no stabilization date. Server loads and named form
  actions already run in the portal routes, and they cover progressive
  enhancement. Remote functions stay limited to the two existing modules.

## Consequences

- The Phase 5 `packages/core` rewrite and the web rebuild both build *inside*
  this shape: new code follows it, rewritten code converges to it. Existing
  deviations are debt (applications cross-module adapter write; Zod contracts
  pending the Effect Schema migration; the `+server.ts` endpoints that
  survived at acceptance have since been removed). Pure domain decision
  helpers are no longer debt after the clarification above.
- Effect guidance now lives in the Effect first section of `AGENTS.md`. The
  earlier `refs/effect.md` note was removed.
- `AGENTS.md` carries the layer summary for day-to-day reference;
  this ADR carries the why and the rejected alternatives.
