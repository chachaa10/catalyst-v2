---
status: completed
updated: 2027-01-02
---

# Streaming page data with skeletons

## Result

All role pages now show a shadcn skeleton while page data streams from the server or while a route change is pending.

- Shared pending UI: `apps/web/src/lib/components/shared/page-skeleton.svelte`.
- Layout boundaries and navigation pending UI: `apps/web/src/lib/shell/app-shell.svelte`, `apps/web/src/lib/shell/student-shell.svelte`, `apps/web/src/routes/(auth)/+layout.svelte`.
- Dev streaming: `apps/web/src/hooks.server.ts` skips response body capture for HTML documents in dev so evlog does not buffer streamed HTML.
- Server loads return a `deferred` promise for page data. Guards, validation, redirects and HTTP errors stay awaited before the promise starts. Pages await it with `const loaded = $derived(await data.deferred)`.
- Component tests compile with Svelte `experimental.async` (`vitest.config.ts`) and use `apps/web/test/component/render-async.ts`.

## Deliberate exceptions

Pages whose awaited query decides a redirect or a 4xx/5xx HTTP status keep that query awaited so response status stays correct. They still use the shared pending skeleton during client-side navigation. Examples include detail pages that return 404 from an awaited lookup, inbox pages that redirect, and pages where a failed read maps to 403 or 500.

Pages with only synchronous loads or guards have no streamed data; they keep their synchronous load and use the shared navigation skeleton.

## Evidence

- `bun run check:fast`: format, lint, svelte, tags, ui barrels, colors, frontend architecture and role coverage pass.
- `bun --cwd apps/web typecheck`: pass.
- `bun run check:architecture`: 25 tests pass.
- Unit and component tests: 125 files, 1088 tests pass.
- Integration tests: 73 files, 484 tests pass.
- Mocked integration tests: 11 files, 59 tests pass.
- Dev probe: `/login` HTML response streams chunked with skeleton markup at about 0.2s and deferred data in a later chunk. Headless browser hydration renders the sign-in form with no page errors.
