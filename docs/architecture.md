# Architecture

Catalyst is one deployable application for one school. Use vertical slices in the core so roles can share a use case without sharing route or persistence code. One database lets a state change and its audit record commit together.

## Layers

Six layers live inside each vertical slice (see ADR 0002). Outside in: Passive View (dumb `.svelte` components: HTML, CSS, props, callbacks), Presentation Model (per-feature runes classes under `apps/web/src/lib/features/<name>/` with `components/` and a model file; routes stay thin composition), Transport Boundary (remote functions decode input, resolve the actor, call a use case, map the result; `+server.ts` is for external consumers only), Application Use Cases (orchestration through ports; owns the transaction), Domain (rules and invariants; Effect signatures throughout), Infrastructure (slice `persistence/` adapters behind ports; `packages/db` holds schema and client only). Providers (runtime, actor, feature flags) compose once at the app root via Svelte context. Presentation Models consume transport calls as `Settled` results (ok/error) and map errors into display state. All server-side code is Effect TS; the browser is the only non-Effect zone.

## Module boundaries

- The web [routes](../apps/web/src/routes) compose features; they hold no logic beyond wiring. Loads return serializable data. Remote functions validate input, resolve the actor, call a use case, and map the result. They do not query Prisma or set business policy.
- A module's `domain/` owns its rules and transitions. It does not depend on Prisma, SvelteKit, or another module. The `application/` layer coordinates commands and queries through ports. Use typed Effect errors for expected failures.
- A module's `persistence/` implements the ports and maps rows to domain values or read models. Keep table details and generated Prisma types out of public results.
- Cross-module callers use the owning module's public facade or an explicit bridge, not its internals. Check the [core package exports](../packages/core/package.json). The [identity slice](../packages/core/src/modules/identity/README.md) is the reference.
- Compose services in [core layers](../packages/core/src/layers.ts) and run them from the [web server bridge](../apps/web/src/lib/server). Do not import the server Effect runtime into browser code.

## Writes and access

Check role and record scope on the server. A hidden control or a role grant alone cannot authorize a record. Apply this to downloads and exports as well as mutations. The [role grants](../packages/core/src/modules/identity/domain/permissions.ts) are only one part of the check.

Put a top-level command and its audit row in the same transaction so a failed write cannot leave a decision without evidence. Send side effects after commit through the outbox. Nested writes join the transaction. Reserve a posting slot with offer acceptance in the same transaction. The [applications adapter](../packages/core/src/modules/applications/persistence/prisma-applications-repository.ts) does that cross-module write deliberately.

Use durable constraints for invariants that must survive concurrent requests. Check the [schema](../packages/db/prisma/schema) and the [migration history](../packages/db/prisma/migrations), including indexes that Prisma cannot express. Use shared Postgres rate limits so separate web instances cannot grant separate budgets. Store times in UTC and use the institution time zone for display and school rules. Store hours as integer minutes.

## Related guidance

- [Database changes](../packages/db/prisma/README.md)
- [ADR 0002](adr/0002-six-layer-slices.md) — why the layers sit inside slices
