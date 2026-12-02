# Data path policies

This document assigns a freshness policy to every read and mutation outside
SvelteKit page loads and form actions. Page and action ownership stays in the
[web data inventory](web-data-inventory.md). This document covers retained HTTP
endpoints, integrations, jobs, core facades, database and auth packages, and
scripts. It records current behavior. It does not move work owned by other
issues.

## Policy vocabulary

| Policy | Meaning |
| --- | --- |
| Request scope | Read once in the request that needs the value. Never reuse it for another actor, role, record scope, or request. |
| Job scope | Read once per run of a scheduled or operator-triggered job. Keep the result inside that run. |
| Bounded freshness | Reuse a stable, non-sensitive value for a stated time. Name the time and the invalidation. Do not apply it to session, actor, permission, Terms, or record-scoped data. |
| Process config | Reuse an environment-derived client or flag for the process lifetime. A client, query definition, or limit constant is not an application record. |
| No shared cache | A private response goes to the caller only. Send `private, no-store` where a signed-in route returns bytes or a report. Never put a private response in a shared HTTP cache. |
| No write cache | A mutation returns its outcome to the caller. Do not store the outcome as a cached read. Keep the transaction, audit row, retry state, and duplicate-submit guard. |

Rules for every path in this document:

- Session, actor, role, permission, Terms, credential, and record-scoped reads
  need request scope. The hook resolves the session once per request and every
  handler uses that result.
- Bounded freshness needs a named TTL and an invalidation path. No retained API
  read has one today, so no retained API read is reused across requests.
- Private responses never use a shared HTTP cache. The retained private byte
  routes set `private, no-store`. The `/api` handlers set no shared cache header
  and accept no cached private body.
- Writes are never cached. A write returns a status, a neutral response, or a
  stream to the caller. A later read goes to the authoritative source.
- Dedupe only within one request or one job run. Do not dedupe an authorization
  check, an audit write, or a state transition.

## Retained endpoints under `/api`

The hook applies the `ai` budget to `/api/ai` and the `api` budget to every other
`/api` path. Better Auth owns the budget on `/api/auth`. Session resolution runs
on every request except `/api/auth`. The Terms gate does not apply to `/api`
because these handlers serve no workspace record. Payload capture skips the
credential and identity routes.

| Path | Reads and writes | Freshness and outcome policy | Boundary check |
| --- | --- | --- | --- |
| `POST /api/login` ([source](../apps/web/src/routes/api/login/+server.ts)) | Reads the active student profile and user for an identifier. Better Auth reads the credential and writes a session. | Request scope. No profile, user, or credential lookup is reused. Return 400 for a bad body, a generic 401 for a bad credential, and a coded 403 for a deactivated or unverified account. 429 passes through. The `Set-Cookie` response goes to the caller and is never cached. | The hook resolves the session for logging only. The `api` budget applies. Payload capture omits the body. Better Auth owns credential checks and its own throttle. |
| `POST /api/signup/employer` ([source](../apps/web/src/routes/api/signup/employer/+server.ts)) | Better Auth writes the user. One transaction writes the company, membership, employer role, and `account.created` audit row. | Request scope. Map validation to 400, duplicate email to 422, and a service fault to 500. A transaction fault deletes the created user before the error returns. No write cache. | The `api` budget applies. Payload capture omits the body. Zod validates the payload. The transaction keeps the audit and role writes together. |
| `POST /api/resend-verification` ([source](../apps/web/src/routes/api/resend-verification/+server.ts)) | Reads the profile and user for an identifier. Better Auth sends a verification email. | Request scope. Return the same neutral message for every accepted identifier. Return 429 with `Retry-After` from the IP counter and pass service faults to the log, not to the caller. No write cache. | The `api` budget applies. The handler adds its own `auth:resend:ip:` counter, so one request consumes both. Payload capture omits the body. |
| `POST /api/ai` ([source](../apps/web/src/routes/api/ai/+server.ts)) | Streams model text from OpenCode Go. No application record is read or written. | Request scope. The `x-chat-session` value or a fresh UUID identifies the provider session. A bad body returns 400. Errors go to the stream or the log, never to a cached response. | The `ai` budget applies. Model choice has a bounded fallback loop, and the model call sets `maxRetries: 0`, so one request cannot loop forever. Payload capture records this path for debugging. |
| `POST /api/neon/ai` ([source](../apps/web/src/routes/api/neon/ai/+server.ts)) | Sends a prompt to the Neon AI gateway. No application record is read or written. | Request scope. Return generated text and usage to the caller. A gateway fault returns 502 with the error message. No write cache. | The `api` budget applies. Effect wraps the gateway call. |
| `GET /api/neon/functions` ([source](../apps/web/src/routes/api/neon/functions/+server.ts)) | Builds a branch function URL and fetches it. | Request scope for the fetch. The URL suffix is process config from the environment. Return the upstream status, body, and target in the JSON response. A bad function name returns 400. No shared cache. | The `api` budget applies. The name pattern bounds the host path. |
| `GET /api/neon/health` ([source](../apps/web/src/routes/api/neon/health/+server.ts)) | Runs `SELECT 1`. Reads environment flags for service availability. | The database probe is request scope. The branch id and service flags are process config. `latencyMs` must measure the probe, not process uptime. The response is a health status, not a private record. No shared cache. | The `api` budget applies. A failed probe throws, so a fault is not reported as healthy. |
| `POST /api/neon/realtime` ([source](../apps/web/src/routes/api/neon/realtime/+server.ts)) | Seals the live pings query for a caller. | Request scope. The query definition is process config. Return the sealed query and `ok: true`. No write cache. | The `api` budget applies. |
| `GET /api/neon/realtime` ([source](../apps/web/src/routes/api/neon/realtime/+server.ts)) | Opens a subscription, inserts one `realtime_ping` row, waits for the row, reads a snapshot, then unsubscribes. | Request scope. The inserted probe row and snapshot belong to this call. Return the inserted id, a bounded row list, and the snapshot status. The `finally` block always releases the subscription. No write cache. | The `api` budget applies. The wait has a 15 second bound. Effect is not used here, so the route keeps its `try`/`finally` cleanup. |
| `GET`, `PUT`, `DELETE /api/neon/storage` ([source](../apps/web/src/routes/api/neon/storage/+server.ts)) | No read or write. The route is disabled because a private file needs a record scope check. | Return 404 for every method. There is nothing to cache. | The `api` budget still applies before the 404. The route never builds a signed storage URL. |

`POST /api/neon/auth`, `/rpc/**`, and the OpenAPI reference are retired.
The [boundary tests](../apps/web/test/e2e/api-boundary.e2e.ts) check that these
routes are unavailable and that the retained routes keep their protections.

## Retained HTTP endpoints outside `/api`

These routes are HTTP reads, not page loads. Their file owners are other issues,
so this document records their policy without changing them.

| Path | Freshness and outcome policy | Boundary check |
| --- | --- | --- |
| `GET /admin/holidays/calendar` ([source](../apps/web/src/routes/admin/holidays/calendar/+server.ts)) | Request scope. Recheck role, assignment, and active term on every GET. A changed role returns 403 and a changed term returns 409. Send `private, no-store`. The Query entry in the client is the only interactive cache. | `requireHolidayReader` reads the session from request headers. The Terms gate applies to the route id. No rate limit because page routes stay unlimited. |
| `GET /admin/reports/export` ([source](../apps/web/src/routes/admin/reports/export/+server.ts)) | Request scope. Resolve the active program and term for this request, then export the aggregate for the requested filter. Send `private, no-store` with an attachment disposition. No shared cache for report data. | `requireAdmin` reads the session from request headers. The Terms gate applies. A failed read maps to its HTTP status. |
| `GET /{adviser,employer,student}/files/[documentId]`, `GET /auditor/queue/[id]/evidence/[documentId]`, `GET /student/templates/file/[kind]` ([sources](../apps/web/src/routes)) | Request scope. The core checks record scope, writes the read audit row, and returns a store grant. The web layer signs a 303 link that expires in 300 seconds. Send `private, no-store` and `no-referrer`. Never show the file inline and never share a signed link across sessions. | `actorForRequest` returns 401 without a session and 403 for an unverified account, a missing role, or the wrong role. The Terms gate applies to the route id. |

## Interactive refresh endpoints

The role slices add private GET endpoints for TanStack Query refreshes. They are
HTTP reads, not page loads. The first render still belongs to the page load, and
the two paths must not fetch the same data for one view. Each endpoint below
reads in request scope, checks the session and role on every call, checks the
active assignment or scope where the screen holds one, returns a private
no-store response, and is never reused for another actor or role. The file
owners keep the code and the client key policy.

| Group | Paths | Policy detail |
| --- | --- | --- |
| Admin | `/admin/home`, `/admin/staff/rows`, `/admin/courses/courses`, `/admin/permissions/group`, `/admin/data-requests/rows`, `/admin/section-courses/list`, `/admin/students/roster` | Request scope. Admin actor and read permission are checked on every call. A stale assignment returns 403 where the request carries its assignment. An unknown permissions group returns 400. The permissions endpoint returns only the selected group. |
| Adviser | `/adviser/reviews/queue`, `/adviser/notices` | Request scope. The adviser actor and assignment are checked before the queue or notice read. |
| Auditor | `/auditor/queue/requests`, `/auditor/queue/[id]/detail` | Request scope. The auditor actor and assignment are checked before the queue or case read. |
| Employer | `/employer/data/applications`, `/employer/data/applications/[id]`, `/employer/data/company`, `/employer/data/notices`, `/employer/data/placements`, `/employer/data/postings`, `/employer/data/postings/[id]` | Request scope. `requireDataActor` checks the session and company scope. Search and status filters are part of the request, not cached state. |
| Student | `/student/notices`, `/student/journal/data`, `/student/war/data`, `/student/placement/folder`, `/student/postings/search`, `/student/applications/[id]/record`, `/student/data-requests/data` | Request scope. The student actor and assignment are checked before the read. A stale assignment returns 403. Search uses the requested text, and the application read uses the requested record within the student's scope. Hours and weeks are read in parallel inside one request. |

## Integrations

| Integration | Policy |
| --- | --- |
| Better Auth ([service](../apps/web/src/services.ts)) | Session, sign-in, sign-up, and verification calls are request scope. The session is resolved once in the hook and reused inside that request only. Sessions, revocation, and email verification live in the database. Never cache a credential outcome. |
| Mail and SMTP ([source](../apps/web/src/lib/mail.server.ts)) | One send is one request or job step. The transport and its verified flag are process config. Temporary SMTP faults retry with a bounded exponential schedule. A duplicate message is preferred to a lost one. Auth callers log a failed send and keep a neutral response. |
| Neon AI gateway, functions, realtime, and storage ([source](../apps/web/src/lib/neon.server.ts)) | Client objects, the pings query, and URL builders are process config. Payloads, sealed queries, probe rows, and snapshots are request scope. The mail, realtime, and storage credentials never reach a response body. |
| OpenCode Go chat ([source](../apps/web/src/lib/opencode.server.ts)) | The provider is built per request with the caller's session id. The gateway prompt cache is external to the app and is keyed by that session. Replies are not persisted and are not reused across sessions. |
| evlog ([capture](../apps/web/src/lib/server/evlog-capture.server.ts)) | A wide event records method, path, status, and duration. API payloads are redacted and clipped at 4096 bytes. Credential and identity routes keep no payload. Logs do not refresh an application cache. |

## Jobs and durable work

| Job | Policy |
| --- | --- |
| Daily sweep ([action](../apps/web/src/routes/admin/+page.server.ts)) | An outside scheduler calls the `runJobs` action with an Admin session. Nothing runs on a timer inside the app. Job scope. `expireOffers`, `deliverNoticeOutbox`, and `sendQueuedNotices` run in one Effect program in that order. No write cache. The action reports the real counts for expired offers, queued notices, sent emails, and failures. A fault returns the mapped status and an error notice. |
| Notice outbox ([source](../packages/core/src/modules/notifications/application/admin-notices.ts)) | The originating command queues the row. The outbox drain reads queued rows in job scope and caps each run. Retry delays and delivery status live on the row. A resend keeps its own outcome. |
| Notice email ([source](../packages/core/src/modules/notifications/application/deliver-notices.ts)) | Job scope, capped at 50 notices per run. A bad address becomes `failed` with a short reason and is not retried. A transport fault keeps the reason on the row for the Admin resend control. SMTP retries stay inside the mail transport. |
| Scripts ([scripts](../scripts)) | Seed, migrate, benchmark, and deploy scripts read one designated environment. A run is the scope. Test and benchmark writes go to disposable fixtures only. No script shares application cache state. |

## Core, database, and auth packages

Core facades own their reads and commands. They use request scope from a page or
HTTP request and job scope from a sweep. They do not use a UI query cache. Each
facade keeps its authorization check, audit row, and transaction boundary. The
database factory owns the connection pool, not a result cache. Better Auth owns
session persistence and revocation. Every read sees the live request or
transaction. See the [architecture document](architecture.md) for layer rules.

## Safe deduplication

These are the only safe reuse points on the covered paths:

- The hook resolves the session once per request. Handlers read `locals.session`
  instead of resolving it again.
- Client objects and query definitions in `neon.server.ts` are created once per
  process. They hold configuration, not user records.
- The mail transport is created once and verified once. Each send still carries
  its own message and outcome.
- The chat provider uses one `x-chat-session` value for one conversation. A new
  conversation gets a new UUID.

Do not reuse a signed-in user's session, actor, role, permission, Terms status,
or record grant beyond one request. Do not dedupe a write or an audit row. Do not
let one actor's response satisfy another actor's read.

## HTTP boundary verification

The retained seams are the hook sequence in
[`hooks.server.ts`](../apps/web/src/hooks.server.ts), the budget rules in
[`rate-limit.server.ts`](../apps/web/src/lib/rate-limit.server.ts), the Terms
gate in [`terms-gate.server.ts`](../apps/web/src/lib/server/terms-gate.server.ts),
the payload policy in
[`evlog-capture.server.ts`](../apps/web/src/lib/server/evlog-capture.server.ts),
and the route guards `actorForRequest`, `requireAdmin`, and
`requireHolidayReader`.

| Control | Where it applies | What the seam proves |
| --- | --- | --- |
| Authentication | `actorForRequest` on private file routes, `requireAdmin` on export, `requireHolidayReader` on calendar, Better Auth on credential routes | A request without a session gets 401 or a sign-in redirect. A private byte route never serves a guest. |
| Authorization | Core reads behind each file and export route, `actorForRequest` role check, assignment and term checks on the calendar | An unverified account, a missing role, the wrong role, or a stale assignment gets 403 or 409. Record scope is checked before a store grant. |
| Terms gate | Route ids under `/dashboard`, `/admin`, `/student`, `/employer`, `/auditor`, and `/adviser` | A signed-in user with pending Terms is redirected to `/terms-and-conditions` before a workspace route or its HTTP read runs. `/api` paths are out of scope because they serve no workspace record. |
| Rate limits | `ai` for `/api/ai`, `api` for other `/api` paths, Better Auth for `/api/auth`, the handler counter for resend verification | Every retained `/api` response outside `/api/auth` carries the limit, remaining, and reset headers. A spent budget returns 429 with `Retry-After`. Page routes stay unlimited. |
| Redaction and audit | `payloadHandle` and the route guards | Credential routes keep no payload. Private routes write an audit row. A capture fault never changes a response. |
| No shared cache | `private, no-store` on byte and report routes, no public cache header on `/api` | A private response is never marked for a shared cache. A signed URL is short-lived and scoped to one grant. |

The focused HTTP boundary spec in
[`api-boundary.e2e.ts`](../apps/web/test/e2e/api-boundary.e2e.ts) exercises these
seams against the production build and the e2e database. It checks rate limit
headers, authentication, role refusal, the Terms gate on a retained HTTP read,
and the absence of a shared cache header. Retired endpoint checks stay with
their owning issues.

## Shared changes for other owners

- `GET /api/neon/health` computes `latencyMs` from module load time, so the value
  is process uptime and not the probe latency. The owner of that endpoint should
  measure the `SELECT 1` call inside the handler. This document records the
  correct policy; no code changed here.
- `docs/README.md` needs one index row for this document. The file is outside
  this issue's scope.
- `GET /admin/home` and `GET /admin/staff/rows` import the deprecated `json`
  helper from `@sveltejs/kit`. GOAL.md records no such import. The SvelteKit 3
  owner should switch them to `Response.json` before the compatibility
  checklist closes.
- The page and form routes that own the daily sweep action and the private byte
  routes keep their current code. This issue documents their policies only.
