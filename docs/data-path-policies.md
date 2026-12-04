# Data path policies

## Reads

- SvelteKit `load` owns the first render. Do not fetch its data again on mount. Use route-local TanStack Query for interactive refreshes and seed it with the load result where appropriate.
- Scope session, actor, permission, Terms, credentials, and record reads to the request. Include actor, role, and assignment scope in private client query keys. Clear old private data when the scope changes.
- Never put private responses in shared HTTP caches. Send `private, no-store` for private bytes and exports. A bounded cache for stable non-sensitive data needs a stated lifetime and invalidation path.
- Reuse process configuration and clients, not request records. Dedupe pure reads only within the request or job that owns them. Do not dedupe access checks, audit writes, or state transitions.

## Writes

- Use named actions for forms and keep a native submission path. Do not add a second JSON transport for the same form.
- Cancel affected reads before an optimistic change. Reconcile with the confirmed server result and roll back only your own failed change. Do not overwrite a newer outcome.
- Distinguish a change, a confirmed no-op, and an outcome that only schedules a side effect. Refresh only the data that changed. Keep retries or duplicate-submit guards at the write boundary. Do not cache write results as reads.
- Authorize a private file against its application record and audit the access before granting a short-lived download. Do not expose raw storage keys or re-enable an unscoped storage API.

## Jobs and integrations

- Read job-owned data once per run. The [Admin daily sweep](../apps/web/src/routes/admin/home.server.ts) expires offers, drains outbox events, then sends queued notices. Keep that order. The deployment needs an external schedule or a named operator. Do not assume the app has a timer.
- For HTTP handlers, follow the [request hook](../apps/web/src/hooks.server.ts), [download bridge](../apps/web/src/lib/server/ojt/private-download.server.ts), and [API boundary tests](../apps/web/test/e2e/api-boundary.e2e.ts). For browser state, start with the [query scope](../apps/web/src/lib/query) and the nearest route-local query.
