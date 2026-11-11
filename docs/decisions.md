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

**Status:** Superseded by ADR-009 **Date:** 2026-11-10

**Context.** A user can be a student and an employer. An employer acts for one company. An auditor reviews assigned cases. An adviser supervises a section.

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

## ADR-009: One role per account

**Status:** Accepted **Date:** 2026-11-11

**Context.** ADR-003 allowed many role assignments for one user. The product needs a simple sign-in flow and a clear audit trail. The school confirmed one role per account.

**Decision.** Store one active role assignment per user. A second role needs a second account. Remove the role switcher. Keep the `user_role_assignment` table for history and scope. Add a partial unique index on `user_id` for an active row.

**Consequences.** The session resolves one role. The UI shows no role switcher. A person with two roles uses two accounts. The model stays ready for a later change. ADR-009 supersedes ADR-003 on the multiple-role point.

## ADR-010: Admin edits the permission matrix

**Status:** Accepted **Date:** 2026-11-11

**Context.** The first release holds five fixed roles. The school needs to adjust access without a code release.

**Decision.** Seed a default permission matrix for the five roles. Store `role_permission` rows for each resource and action. The admin edits the matrix. Each change writes an audit row. The server checks the permission in the use case and the query.

**Consequences.** A permission change is a data change. The role set stays fixed. The UI hides a control without the permission. The server enforces the permission. A cache expires after a change.

## ADR-011: Initial password uses the student ID

**Status:** Accepted **Date:** 2026-11-11

**Context.** The admin imports many students. The school wants a simple first login. The student ID is not secret. The school accepted the risk.

**Decision.** Set the initial password to `<studentid>lcc`. Do not force a change at first login. Show a warning after the first login.

The student changes the password. The admin resets it. The login route uses a rate limit.

**Consequences.** Every new account starts with a public password. The system needs login rate limits, audit rows, and a clear warning. A later release should force a change. The planning document records the risk.

## ADR-012: Program and course lists live in code

**Status:** Accepted **Date:** 2026-11-11

**Context.** The school lists 14 programs. The first release needs a stable list. The admin cannot edit the list.

**Decision.** Seed the 14 programs and the `OJT1` and `OJT2` courses in code. The admin cannot add or edit a program or a course in the first release. A change needs a code release.

**Consequences.** The school cannot add a program without a release. The code version holds the seed data. A later release can move the lists to the database. The admin still creates terms and sections.

## ADR-013: Employer opens the accreditation case

**Status:** Accepted **Date:** 2026-11-11

**Context.** The employer knows the program and the term. The auditor needs the evidence in one place.

**Decision.** The employer opens a verification case for a company, a program, and a term. The case holds the company documents, the MOA, and the program details. The auditor approves or rejects with a reason. The admin can reopen a rejected case.

**Consequences.** The employer controls the timing. The auditor sees one case per program and term. The admin has a recovery path. The case is the only path to an accreditation.

## ADR-014: Section-based advising

**Status:** Accepted **Date:** 2026-11-11

**Context.** The school groups students into sections. One adviser handles many sections. A section holds many students. The admin assigns the adviser. The earlier docs used the term cohort.

**Decision.** Use `Section` as the advising group. A section holds one program, one practicum course, one term, one adviser, and many course enrollments. An adviser can hold many sections. The admin creates a section and assigns or reassigns the adviser. The student import uses a section code.

**Consequences.** The section sets the adviser scope. Reports and audit rows use the section scope. The data model uses `Section`. The docs replace cohort with section.
