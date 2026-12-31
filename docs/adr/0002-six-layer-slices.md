---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# ADR 0002: Six layers inside vertical slices, Effect throughout

- **Status:** Accepted (architecture grilling, 2026-12-11). Amended 2026-12-20 for portal transport and presentation model shape, and 2026-12-27 for authenticated binary downloads.

## Decision

The six layers are the internal structure of each vertical slice, not a repo-wide horizontal tree. Server-side code is Effect TS throughout: Domain, Application, Infrastructure and Transport. The browser is the only non-Effect zone.

1. **Passive View** - dumb `.svelte` components with HTML, CSS, props and callbacks. No stores, Effect or fetching. Ephemeral UI state may live in the component. Anything derived, shared, fetched or business-meaningful lives in the Presentation Model. Logic beyond display is a smell.
2. **Presentation Model** - per-feature reactive state and interaction logic under `lib/features/<name>/`. The default is thin view components beside plain helpers for derived values, filters and display mapping. A runes class (`.svelte.ts`) is allowed when one page coordinates state across three or more sibling components and callback props stop being readable. Routes stay thin composition. No external store library. Every transport call returns a `Settled<T>` via `settle`. The model branches on ok and error, maps errors to display state and never lets a throw reach the view. Root providers (Effect runtime and Layers, session actor, feature flags) mount once at the app root via Svelte context. A feature adds its own provider only when it owns scoped services.
3. **Transport Boundary** - SvelteKit server loads serve portal reads and named form actions serve portal submissions. `+server.ts` endpoints survive only for external or machine consumers (webhooks, Neon functions, health) and authenticated binary downloads. A scoped `+server.ts` GET route may stream a download only when it resolves the session actor, calls an authorized read use case and returns the file. It makes no access decision and holds no policy. Remote functions stay limited to `design-system/catalog.remote.ts` and `routes/terms-and-conditions/terms-acknowledgement.remote.ts`. Transport resolves the session actor, decodes input against the slice contract with Effect Schema, calls the use case and maps the result. Authorization (role and record scope via domain policy) happens in the use case.
4. **Application Use Cases** - per-slice `application/` layers orchestrate commands and queries through ports, compose services in `packages/core/src/layers.ts` and own the transaction boundary. A command and its audit row commit together. Side effects (email, notifications) go through the `jobs` table after commit. Cross-module writes use the owning module's port or facade inside the same transaction. Transactions propagate as an Effect service (a scoped `Tx` Layer holding the transaction client), never as handles threaded through port signatures.
5. **Domain** - business rules and invariants in Effect. Fallible domain operations return `Effect<Out, DomainError>` with tagged error unions (see below). Synchronous computation stays synchronous inside `Effect.gen`. No Prisma, SvelteKit or other-module internals.
6. **Infrastructure** - concrete implementations behind ports in each slice's `persistence/` folder. Prisma adapters map rows to domain values or read models. `packages/db` stays schema, migrations and generated client only. Generated Prisma types never escape into public results.

### Domain effect boundary

Pure decision helpers are an allowed exception. A deterministic helper that maps facts to a typed code, reason or problem record stays synchronous. It has no failure channel and no port. A domain operation that can fail or needs a port returns `Effect<Out, DomainError>` with a tagged error union. Callers lift pure results into the Effect model at the application boundary.

Contracts (`*.contract.ts` per slice) are the wire DTOs. Effect Schema defines `Encoded` (wire) and `Type` (decoded). Transport decodes, use cases consume the decoded type, and Presentation Models share only contract types, never domain entities or persistence rows.

Browser code calls the transport with plain async/await through `settle` and treats every outcome as a `Settled<T>` Result. Typed errors become display state. Browser code may carry Effect types as plain data but never imports the server runtime.

Enforcement is mechanical: package export maps (`*.public.ts` facades) plus oxlint import restrictions per layer (Domain imports no Prisma, SvelteKit or internals; Application imports no concrete adapters; components import no stores, Effect or `lib/server`). Add new `catalyst/*` lint rules only where stock config cannot express a boundary.

## Testing

Integration tests (use cases against fake ports, persistence adapters against a test database) and e2e tests through the real transport are the default. Write unit tests only for pure domain logic impractical to reach through integration, or as a regression pin for a subtle invariant. Presentation Models are covered through e2e flows, with a fake transport only where a flow cannot run e2e. A Passive View that needs a logic test has a leak. See `apps/web/test/` for the integration and e2e boilerplate.

## Considered options

- **Horizontal layers repo-wide** - rejected: recreates cross-slice coupling. Roles sharing use cases is the point.
- **Effect-free Domain** - rejected: one typed-error vocabulary across all layers beats a lift and translate step at the application boundary. Pure decision helpers stay synchronous.
- **Effect Atom for presentation state** - rejected: runes classes do the same job with no new dependency and no browser Effect runtime.
- **Explicit transaction handles through port calls** - rejected: signature pollution and a forgettable obligation. A scoped `Tx` service makes joining the transaction the default.
- **Unit-heavy test pyramid** - rejected: risk lives at the seams (ports, transactions, transport).
- **Remote functions as canonical transport** - rejected: experimental with no stabilization date. Server loads and named form actions cover progressive enhancement.

## Consequences

- New code follows this shape and rewritten code converges to it.
- Effect guidance for day-to-day work lives in the Effect first section of `AGENTS.md`. This ADR carries the rationale and rejected alternatives.
