# Decisions

This file records architecture decisions. Append a new record when a choice affects more than one module. Do not rewrite an old record. Mark a replaced record as `Superseded by ADR-NNN`.

## ADR-001: Modular monolith with vertical slices

**Status:** Accepted **Date:** 2026-11-10

**Context.** The product serves five roles and one institution. The team is small. The first release needs one deployable and one database.

**Decision.** Use one SvelteKit app, one business package, and one database package. Put a vertical slice inside each business module. A slice holds its domain, use cases, ports, adapters, contract, and public facade.

**Consequences.** A feature change stays in one folder. Module boundaries need review and a dependency rule. A future split into services stays possible. The team avoids distributed transactions and extra infrastructure.

## ADR-002: Better Auth owns credentials, identity owns roles

**Status:** Accepted **Date:** 2026-11-10

**Context.** Better Auth generates `user`, `session`, `account`, and `verification`. The portal needs five roles with scopes and an audit trail.

**Decision.** Better Auth owns credentials and sessions. The identity module owns role assignments. Role rows reference the Better Auth user ID. Do not add a role column to the Better Auth user table.

**Consequences.** Credentials have one owner. Role changes get an audit row. A query joins the auth user table to the role table. The app does not use the Better Auth role plugin.

## ADR-003: Role assignment rows carry scope

**Status:** Accepted **Date:** 2026-11-10

**Context.** A user can be a student and an employer. An employer acts for one company. An auditor reviews assigned cases. An adviser supervises a cohort.

**Decision.** Store each grant in `user_role_assignment` with `role`, `scope_type`, `scope_id`, `status`, `granted_by`, `granted_at`, and `revoked_at`. Add a partial unique index on the active tuple. The session carries the active assignment.

**Consequences.** The model supports history and multiple roles. Postgres needs a partial index in a SQL migration. Each request resolves the active role and scope. A role switcher is a product need.

## ADR-004: Effect runtime at the server edge

**Status:** Accepted **Date:** 2026-11-10

**Context.** SvelteKit has no dependency injection container. Effect 4 provides services, layers, typed errors, and resource control.

**Decision.** Compose `AppLayer` in `packages/core/src/layers.ts`. Create one `ManagedRuntime` in `apps/web/src/lib/server/runtime.server.ts`. SvelteKit actions and oRPC handlers call `runtime.runPromise`. Keep Effect out of Svelte components and browser code.

**Consequences.** One composition root. Tests replace a layer with an in-memory adapter. The app does not create a client or runtime per request. A serverless cold start pays one runtime setup cost.

## ADR-005: Actions and oRPC are adapters

**Status:** Accepted **Date:** 2026-11-10

**Context.** The app uses SvelteKit form actions and oRPC. Two business paths would drift.

**Decision.** Both adapters parse input, resolve the actor, call one use case, and map the result. Business rules live in the use case. Contract schemas live in the module.

**Consequences.** A rule changes in one place. Each adapter needs a small mapper. A new transport adds an adapter, not a new business path.

## ADR-006: Audit writes in the same transaction

**Status:** Accepted **Date:** 2026-11-10

**Context.** A state change without an audit row breaks the compliance story. A separate write can fail after the state change.

**Decision.** A use case writes its audit row through the audit port in the same transaction. A denied action writes an audit row without a state change.

**Consequences.** State and audit commit together. The audit port needs the transaction handle. A rollback removes both rows. Denied actions need a separate short transaction.

## ADR-007: Outbox for side effects

**Status:** Accepted **Date:** 2026-11-10

**Context.** Email, notifications, and report refreshes can fail. A failure must not roll back a valid business transaction.

**Decision.** Write an outbox row in the business transaction. A worker claims rows, delivers each event, and retries with backoff. Handlers are idempotent.

**Consequences.** Delivery is eventual. The worker needs a queue claim query and a dead-letter state. Local development needs a worker process or a manual drain command.

## ADR-008: Rate limits at the HTTP boundary

**Status:** Accepted **Date:** 2026-11-11

**Context.** The app has public API and RPC routes. An abusive client can exhaust the AI budget or the database. The app runs on several serverless instances, so an in-memory counter does not work.

**Decision.** Run one limiter in `apps/web/src/hooks.server.ts` after auth. It covers `/api/*` and `/rpc/*`. It uses fixed windows in the `rate_limit` Postgres table through `consumeRateLimit`. Key signed-in requests by user ID and anonymous requests by client IP.

Use 100 requests per minute for general routes, 6 for AI, and 10 for auth. Return 429 with `Retry-After` and `X-RateLimit-*` headers. Fail open when the counter store fails, and log the failure. Better Auth uses the same table through `customStorage` for its auth routes.

**Consequences.** Counters live in the database. All instances see one count, and a restart keeps it. Each limited request costs one database statement. A database outage disables the limiter, so the app stays available. The `rate_limit` table needs a migration in every environment.
