# Dependency cleanup and SvelteKit 3 follow-up

This plan tracks completed work and the verification still needed.

## Target architecture

- SvelteKit `load` owns the data a page needs on first render. Use TanStack Svelte Form for every app form and SvelteKit form actions for server-side submission. Use SvelteKit endpoints when interactive features need an HTTP API.
- Keep **TanStack Svelte Query** for interactive data such as polling, infinite scroll, live search, and optimistic updates. Keep its provider and make QueryClient setup independent of oRPC. Do not fetch the same data through both `load` and Query. Keep TanStack Svelte Table unchanged.
- Keep Effect on the server. The review found no direct client-side Effect imports. Keep the existing server runtime, service layers, and typed error handling. Move Effect composition behind a server package API before considering removal of the web package's direct dependency.
- Keep evlog. Its use is verified in [the server hooks](apps/web/src/hooks.server.ts) and [Vite config](apps/web/vite.config.ts). Keep request logging, redaction, and audit behavior during the cleanup.

## 1. Remove oRPC. Keep TanStack Svelte Query.

- [x] The in-repo search found no consumer for `/rpc` or `/rpc/api-reference`. Evidence is in [ORPC-GATE.md](ORPC-GATE.md).
- [x] Confirmed that no deployed consumer uses `/rpc` or `/rpc/api-reference`. Owner sign-off is recorded in [ORPC-GATE.md](ORPC-GATE.md).
- [x] Moved QueryClient creation into `apps/web/src/lib/query/client.ts`. The provider and devtools stay in [the root layout](apps/web/src/routes/+layout.svelte).
- [x] Removed the RPC and OpenAPI route, the browser and server oRPC clients, the hook bootstrap, and the RPC context and types. Removed the oRPC transport exports and `@orpc/*` dependencies from the web and core packages; the root catalog entries are removed by the parent.
- [x] Retired the oRPC benchmark. Removed obsolete `/rpc` branches in logging, rate limiting, and the Terms gate. Preserved those controls for `/api/*`. Updated [the architecture docs](docs/architecture.md) and benchmark docs.

## 2. Remove `jose`

- [x] The in-repo search found no consumer for the Neon Auth verification endpoint. Evidence is in [NEON-GATE.md](NEON-GATE.md). No unverified token decoding was added.
- [x] Confirmed that no deployed consumer uses the Neon Auth verification endpoint. Owner sign-off is recorded in [NEON-GATE.md](NEON-GATE.md). Any future replacement must verify the signature, issuer, and audience.
- [x] Retired the endpoint and its JWT verifier in [the Neon server module](apps/web/src/lib/neon.server.ts). Removed the `jose` dependency, the Neon Auth health flag, and the unused environment settings. Better Auth sessions and unrelated Neon integrations stay intact.

## 3. Replace Superforms

- [ ] Migrate one form at a time. The review found Superforms in 43 web source files. TanStack Svelte Form is now in use, but the migration remains incomplete.
- [ ] Standardize every app form on TanStack Svelte Form, including simple forms and forms that do not currently use Superforms. Keep native form controls and SvelteKit form actions. Server validation and authorization remain the source of truth.
- [ ] Preserve field and form errors, submitted values, pending states, success feedback, redirects, and multipart uploads where applicable. Preserve progressive enhancement for forms that work without JavaScript today.
- [ ] Remove Superforms adapters, helpers, and the dependency once no callers remain. Verify representative flows, including Terms acceptance, admin forms, and the student WAR editor.

## 4. Use one Prisma adapter

- [x] Update [the existing Prisma factory](packages/db/src/index.ts) to use `@prisma/adapter-pg` for both local Docker Postgres and pooled Neon on Vercel's Node runtime. Keep Prisma in `packages/db` and the existing Effect database service in core. Do not add a second client or runtime. Remove `@prisma/adapter-neon` after the isolated branch check.
- [x] Verify the Node build and a database read and write against an isolated Neon branch before removing `@prisma/adapter-neon`. Evidence is in [NEON-PREVIEW-CHECK.md](NEON-PREVIEW-CHECK.md). Pool size stays at the PrismaPg default and needs review when deployment concurrency increases.
- [ ] Keep pooled `DATABASE_URL` for application traffic and use direct `DATABASE_URL_UNPOOLED` for deployed migrations. The [Prisma config](packages/db/prisma.config.ts) already reads these names. Keep local migrations on Docker and previews off the production database.

## 5. Finish the SvelteKit 3 review

The app already declares SvelteKit `^3.2.0`. Use the [official migration guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3) and current source rather than the generated file lists.

- [x] `page.url`: The root layout only reads it. No change needed there.
- [x] Response helpers: No imports of SvelteKit's deprecated `json` or `text` helpers were found in web source.
- [x] `invalidateAll`: No callers remain in web source. The seven earlier callers use `refreshAll` so a refresh keeps `page.state`, and the holiday route now uses TanStack Query (#50).
- [x] `goto`: Filter and notice updates target known routes or a copy of the current URL. The optional related-record toast link is internal and reports a failed navigation.
- [ ] Enhanced forms: Current explicit POST targets use same-page named actions. Both dynamic forms, the notice card and WAR editor, receive `?/…` targets. Keep intentional action redirects and recheck targets as forms move off Superforms.
- [ ] `handleError`: The installed evlog hook supports Kit 3. It leaves plain app, framework, and validation errors to Kit. It logs unexpected `Error` instances within the existing redacted request event and keeps its structured `EvlogError` behavior. Verify the error and redaction paths at runtime before retiring the checklist.
- [x] Redirects: `redirect` targets are app paths, including dynamic role homes and record detail paths. Signed document downloads use a separate HTTP response with an intentional storage destination. No external `redirect` opt-in is needed.
- [x] Dev asset CORS: No cross-origin dev asset consumer was identified. Leave Vite defaults unchanged.
- [ ] No `@migration-task` comments remain in the current source. Retire the [generated migration checklist](apps/web/MIGRATION_TASKS.md) only after integration and verification.

## 6. Improve data fetching, mutations, and caching

- [x] Reproduce the [fetch and mutation benchmarks](performance-benchmarks/README.md) against a production build on an isolated database. The like-for-like results are in [PERFORMANCE-COMPARISON.md](PERFORMANCE-COMPARISON.md). Admin home p95 and adviser transaction count still need a repeat run on a quiet host.
- [ ] Render only the active role or resource group on the Admin permissions screen. On confirmed read hotspots, remove duplicate database reads, batch related reads where useful, and return only the fields and rows the screen needs. Reuse session, actor, and permission lookups within a request where they repeat. Keep authorization checks at the server boundary.
- [ ] Measure mutation time separately from the refresh that follows it. Avoid broad reloads when only a known load dependency or query key changed. For every user mutation that affects TanStack Svelte Query data, cancel affected in-flight reads, snapshot the relevant cache entries, and apply the optimistic change immediately to affected detail and list entries. On success, reconcile with the server response and invalidate related keys that need a fresh read. On failure, roll back the failed change and show an error without undoing newer successful changes. Permission changes and other sensitive writes show a pending state without granting access or displaying an unconfirmed decision as final. Update server-side caches only after commit. Preserve duplicate-submit protection, transactions, audit records, and write ordering.
- [ ] Handle no-op mutations explicitly. If the server confirms that the requested value already matches the stored value, leave the cache unchanged or reconcile any optimistic change back to the confirmed value. Show an unchanged outcome when feedback is needed. Do not report a new change, invalidate queries, or reload the page. For actions that perform a side effect without changing cached data, report the real outcome without touching the cache. Keep server validation, authorization, and required audit behavior.
- [ ] Inventory every application data fetch and give it a cache policy. Keep initial page data owned by SvelteKit `load`. Deduplicate repeated server reads within each request and cache stable, non-sensitive reads across requests only where bounded freshness and invalidation are safe. Keep session, authorization, and other reads that need current data request-scoped. Use TanStack Svelte Query for every interactive client read, with stable keys and explicit freshness and retention. Scope private keys to the actor, role, and applicable record scope and filters. Clear private cache data on sign-out or identity changes. Never serve private responses from a shared HTTP cache. Invalidate affected entries after successful writes. Do not cache writes.
- [ ] Verify cache policy coverage for all read paths. Test request-local deduplication, reuse of fresh data without extra fetches, refetch after expiry or invalidation, an immediate optimistic cache update before the response, reconciliation after success, rollback on failure, overlapping writes, no-op submissions and side-effect-only actions without unrelated refetches, and isolation across users and roles. Compare p50 and p95 latency, response bytes, query counts, and post-mutation requests before and after. Report whether the targeted paths improved and whether representative paths regressed. Run write benchmarks only on isolated test data.

## 7. Give important UI sections a card surface

- [ ] Review the five role workspaces for important content that sits directly on the page background. Use the existing `Card` component or `bg-card` for forms, record details, summaries, and primary action groups that need a visible boundary.
- [ ] Use the theme's card surface: white in light mode and the existing dark card color in dark mode. Keep the page background distinct. Use the existing border, radius, and spacing tokens. Do not wrap each field, button, or table row in a separate card.
- [ ] Check representative screens at phone and desktop widths in both themes. Confirm that panels stand out and that text, status colors, validation messages, and focus indicators remain readable.

## Verification before merge

- [ ] Update the lockfile and check that retired packages have no remaining direct imports or declarations. A transitive dependency may still appear in the lockfile.
- [ ] Run `bun run check`, `bun run check-types`, `bun run test:unit`, `bun run test:e2e`, and `bun run build`.
- [ ] Verify authentication, authorization, form submissions, uploads, redirects, and request logging on the affected paths. Confirm retained API routes still have their existing protections.
