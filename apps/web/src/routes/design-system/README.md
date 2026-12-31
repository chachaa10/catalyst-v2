---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Design-system route

Always open the live catalog before you build or fix UI. In local development the route is `http://localhost:5173/design-system`. Read the active port from the dev server output when it differs. The route returns 404 in production builds.

## Adding a section

1. Add a Passive View section component in `src/lib/features/design-system/components/`.
2. Wire a `LazySection` in `+page.svelte` with a matching `anchorId`.
3. Add the matching navigation entry in `catalog-shell.svelte`.
