# Loading and streaming

Use the shared streaming pattern for page data and loading states across every role portal and auth page.

## Ownership

- `apps/web/src/lib/components/shared/page-skeleton.svelte` owns the page-level skeleton.
- `apps/web/src/lib/shell/app-shell.svelte`, `apps/web/src/lib/shell/student-shell.svelte` and `apps/web/src/routes/(auth)/+layout.svelte` own the pending boundary, failed alert and navigation skeleton.
- Page loaders return a `deferred` promise for page-specific data. Page components render the resolved value. Do not add per-page route spinners or duplicate route boundaries for normal page loading.
- `apps/web/src/hooks.server.ts` skips HTML body capture in dev so evlog does not buffer streamed responses.

## Server load contract

Keep auth guards, parent data, request parsing, validation, redirects and `error(4xx)` checks awaited before the promise starts. Put page-specific reads and their plain mapping inside one deferred async IIFE.

```ts
export const load = (async ({ locals, parent }) => {
  const { actor } = await parent();
  const { account } = await loadRoleHome(locals.session, "auditor");

  const deferred = (async () => {
    const result = await runServerEffect(queueQuery({ actor }));

    return { queue: result.ok ? result.value : null };
  })();

  return { account, deferred };
}) satisfies PageServerLoad;
```

Rules for the deferred payload:

- Resolve plain, devalue-safe values. Map Effect failures to a plain result shape inside the promise. Raw `Error` or Effect cause objects fail serialization.
- Keep cookies, flash writes, `setHeaders`, `redirect` and HTTP `error` checks outside the deferred work.
- Carry `actor` explicitly when work uses request identity. Request-scoped caches may not cover work after the shell flushes.
- Keep form actions unchanged. They are not part of the page load stream.

### Status decisions stay awaited

When the awaited query decides a redirect or a 4xx/5xx HTTP status, keep that query awaited before returning. Examples are a detail 404 lookup, an inbox redirect and a failed desk read that maps to 403 or 500. That page keeps the shared navigation skeleton during client navigation. It does not stream the first response because changing the status after headers flush is not safe.

## Page component contract

Read the deferred value once in the page script and use it in derived state and markup.

```svelte
let { data, form }: PageProps = $props();

const loaded = $derived(await data.deferred);
```

Keep layout data and plain load fields on `data`. Keep `form`, `params` and route state unchanged. The layout boundary shows `PageSkeleton` while the promise is pending and a generic alert if it fails.

## Skeleton contract

- Build skeleton blocks from shadcn `Skeleton` imported from `#lib/components/ui/skeleton/index.js`.
- Wrap skeleton families in `role="status"` with `aria-busy="true"` and an sr-only loading label. Mark the decorative blocks `aria-hidden="true"`.
- Match the final layout closely enough that resolving content does not shift the page.
- Use design tokens only. Use `motion-safe:` for new animation. The shared `Skeleton` already guards its shimmer.
- Use `Skeleton` when the final layout is known. Use `Spinner` inside buttons and short in-control waits.
- Show empty and error outcomes after the promise resolves with existing feedback components such as `FeedbackState`.

## Test contract

- Component tests compile with Svelte `experimental.async`. Import `renderAsync` from `apps/web/test/component/render-async.ts` or `@test/component/render-async.ts` and await initial render.
- Assert the loaded content after the deferred value resolves. For loading-state proof, capture both the skeleton state and the loaded state.
- Update fixtures to match the `deferred` shape. Resolve the promise in the fixture or the test.
- Fix slow shared setup in `beforeAll`. Do not raise test timeouts to mask timing.
- Verify the affected pages in a browser with the dev login flow from `docs/agents/dev-login.md`. Check the skeleton appears and the loaded page renders without page errors.
- Run `bun run check:fast`, `bun --cwd apps/web typecheck` and the affected unit, component and integration suites.
