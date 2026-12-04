# UI system

Use the [design direction](../DESIGN.md) for visual intent. Use [app.css](../apps/web/src/app.css) for token values and [components/ui](../apps/web/src/lib/components/ui) for primitives. Do not copy token values into routes. Use semantic tokens and check both themes.

## Components

Use the shared primitive when one exists. Choose semantic markup for the rest. The [native element check](../apps/web/scripts/svelte-tags.ts) is the source for covered tags and hidden input exceptions. For a genuine exception, use a `ste-svelte-tag-ok:` markup directive with the reason. Trim the baseline after replacing an old site. Do not update it to admit a new violation. Keep legacy wrappers stable during migration. Do not add new call sites.

## Forms

- Keep one validation schema shared by the client and named SvelteKit server action. Keep native method, action, and named controls so the form works without JavaScript.
- The server authorizes the mutation and returns its confirmed result. Preserve input on failure and connect field errors to their controls. Show pending state and stop repeat submissions without removing access to the error or outcome.
- Enhance forms with TanStack Svelte Form and the route's action transport, not a parallel JSON API. See the [Admin action transport](../apps/web/src/routes/admin/admin-action-transport.ts). Use the [data path policies](data-path-policies.md) for loads and interactive refresh.
- Sign out through the named form action, not a client-only click handler.

## Feedback and accessibility

Show one toast per submission for a transient outcome. Keep a persistent reason or next step with the affected record. Do not repeat it in a toast on each render. Use text, not color alone, for statuses and outcomes.

Keep a visible focus indicator, keyboard access to every action, and focus return after dialogs. Give input errors and asynchronous announcements an accessible home. Respect reduced motion. Keep the same tasks available on phones and desktops. Check the layout with zoom, long text, and empty, pending, and failed reads.
