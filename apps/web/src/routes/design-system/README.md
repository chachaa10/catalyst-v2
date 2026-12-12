# Design-system route

This folder holds the dev-only catalog route for the Catalyst design system.

## Rule

Always open the live catalog before building or fixing UI. In local development the route is `http://localhost:5173/design-system`. Read the active port from the dev server output when it differs. The route returns 404 in production builds.

## What lives here

- `+page.svelte` composes the catalog sections.
- Section components live in `src/lib/features/design-system/components/`.
- The catalog model lives in `src/lib/features/design-system/model.svelte.ts`.
- The shell with the sidebar navigation lives in `catalog-shell.svelte` in the same components folder.

## Sources of truth

- Design tokens live in `src/app.css`. IBM Plex Sans, Serif, and Mono are the text families.
- The shadcn-svelte sections document tokens, primitives, and page patterns from the preserved preset.
- App pages use shadcn-svelte parts imported from `#lib/components/ui/<part>/index.js` entries. The catalog sections show those parts with the same classes as production pages.
- Icons come from Hugeicons only, through `@hugeicons/svelte` and path imports from `@hugeicons/core-free-icons`. Use 16px in controls, 20px in toolbars, and 24px for feature icons.

## Adding a section

1. Add a Passive View section component in `src/lib/features/design-system/components/`.
2. Wire a `LazySection` in `+page.svelte` with a matching `anchorId`.
3. Add the matching navigation entry in `catalog-shell.svelte`.

## Auth pages

The login, employer sign-up, and password recovery pages in `src/routes/(auth)/` use the catalog section patterns for fields, password input, checkbox, buttons, and alerts.
