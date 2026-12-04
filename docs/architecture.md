# Architecture

Catalyst is one deployable application for one school. Use vertical slices in the core so roles can share a use case without sharing route or persistence code. One database lets a state change and its audit record commit together.

## Module boundaries

- The web [routes](../apps/web/src/routes) own presentation. Loads return serializable data. Named actions validate input, resolve the actor, call a use case, and map the result. They do not query Prisma or set business policy.
- A module's `domain/` owns its rules and transitions. It does not depend on Prisma, SvelteKit, or another module. The `application/` layer coordinates commands and queries through ports. Use typed Effect errors for expected failures.
- A module's `persistence/` implements the ports and maps rows to domain values or read models. Keep table details and generated Prisma types out of public results.
- Cross-module callers use the owning module's public facade or an explicit bridge, not its internals. Check the [core package exports](../packages/core/package.json). The [identity slice](../packages/core/src/modules/identity/README.md) is the reference.
- Compose services in [core layers](../packages/core/src/layers.ts) and run them from the [web server bridge](../apps/web/src/lib/server). Do not import the server Effect runtime into browser code.

## Writes and access

Check role and record scope on the server. A hidden control or a role grant alone cannot authorize a record. Apply this to downloads and exports as well as mutations. The [role grants](../packages/core/src/modules/identity/domain/permissions.ts) are only one part of the check.

Put a top-level command and its audit row in the same transaction so a failed write cannot leave a decision without evidence. Send side effects after commit through the outbox. Nested writes join the transaction. Reserve a posting slot with offer acceptance in the same transaction. The [applications adapter](../packages/core/src/modules/applications/persistence/prisma-applications-repository.ts) does that cross-module write deliberately.

Use durable constraints for invariants that must survive concurrent requests. Check the [schema](../packages/db/prisma/schema) and the [migration history](../packages/db/prisma/migrations), including indexes that Prisma cannot express. Use shared Postgres rate limits so separate web instances cannot grant separate budgets. Store times in UTC and use the institution time zone for display and school rules. Store hours as integer minutes.

## Related guidance

- [Cross-module rationale](design/shared/design-decisions.md)
- [Data ownership and freshness](data-path-policies.md)
- [Database changes](../packages/db/prisma/README.md)
