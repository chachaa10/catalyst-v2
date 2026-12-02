# oRPC retirement gate

Issue #61, parent #49. This note records the consumer evidence and the state
of the change.

## Consumer evidence

I searched the whole repository for `/rpc`, `/rpc/api-reference`, `orpc`,
`appRouter`, and `$client`. The search covered source files, tests, configs,
benchmarks, and docs. It excluded `node_modules` and `.git`.

No in-repo consumer calls `/rpc` or `/rpc/api-reference`. Every match belongs
to one of these groups:

- The transport itself: `packages/core/src/transport/orpc/**` and its exports.
- The browser and server clients: `apps/web/src/lib/orpc.ts` and
  `apps/web/src/lib/orpc.server.ts`. The browser client builds the `/rpc` URL.
  No component or route imports it.
- The route that serves `/rpc`: `apps/web/src/routes/rpc/[...rest]/+server.ts`.
- The benchmark script: `performance-benchmarks/scripts/orpc.ts`. It calls the
  route directly. It does not represent an app consumer.
- The retained request guards: evlog payload capture, rate limiting, and the
  Terms gate. Their `/rpc` branches are now removed.
- Planning and history: `GOAL.md`, `docs/architecture.md`,
  `docs/web-data-inventory.md`, `docs/_archive/decisions.md`, and
  `performance-benchmarks/README.md`.

I also searched `apps/web/test`, the core tests, and deployment config for
`/rpc` and `orpc`. Those searches returned no callers. No e2e test targets the
route. No external API client exists in the repository.

The evidence is in-repo. The local 404 checks prove retirement in this build.
They do not prove that deployed consumers are absent on their own.

The deployment owner confirmed on 2026-12-02 that no deployed client,
scheduled job, script, or health monitor uses `/rpc` or `/rpc/api-reference`.
Vercel request logs for both production projects returned zero records for
both paths in the available 30-minute window. Longer retention needs
Observability Plus, but the owner confirmation closes the external consumer
gate. The route was not used by any app screen, so retiring it removes no
in-repo feature.

## What the change does

- Removes the oRPC clients, the RPC context, the global `$client` type, and the
  hook bootstrap.
- Removes the `/rpc` route and the oRPC transport and its package exports.
- Removes all `@orpc/*` declarations from `apps/web/package.json` and
  `packages/core/package.json`.
- Removes the oRPC benchmark and its sections from the benchmark README.
- Keeps evlog request logging, the Terms gate, and rate limiting for `/api/*`.
- Keeps TanStack Query independent. `apps/web/src/lib/query/client.ts` creates
  the `QueryClient`. `apps/web/src/lib/query/scope.svelte` and the root layout
  provide it and the devtools.
- Records the SYS-DD-002 supersession in
  `docs/design/shared/design-decisions.md`.

No server code gains a `try` or `catch` block.

The root catalog no longer declares `@orpc/*`. The regenerated lockfile keeps
only optional upstream peer metadata. The
[API boundary checks](apps/web/test/e2e/api-boundary.e2e.ts) exercise the retired
routes and the protections on retained endpoints.
