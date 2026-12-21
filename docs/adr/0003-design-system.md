# ADR 0003: shadcn-svelte design system with a dev-only catalog route

- **Status:** Accepted (design-system grilling, 2026-12-11)
- **Context:** The SvelteKit UI was removed from this branch (services-only
  state). Before the ADR 0002 presentation rebuild starts, the component
  foundation needs to exist and be inspectable. A shadcn-svelte preset
  (`b1FQgLzTM`: style nova, baseColor neutral, iconLibrary hugeicons, radius
  0.625rem, blue primary `#1447e6` light / `#193cb8` dark) was preserved as
  static artifacts at the repo root (`public/design-system.html`,
  `public/design-system/preset-theme.css`, `preset-components.json`) from an
  earlier design-system exploration.

## Decision

Adopt shadcn-svelte as the design system, hand-applying the preserved preset:

- `preset-theme.css` becomes `apps/web/src/app.css`, with the
  `@fontsource-variable/ibm-plex-sans` import replaced by self-hosted
  `@font-face` rules (IBM Plex Sans woff2 400/500/600/700 and IBM Plex Mono
  ttf 400/500/600/700 under `apps/web/static/fonts/`, OFL licenses included)
  and a `--font-mono` theme token added.
- `apps/web/components.json` takes the preset configuration (nova, neutral,
  hugeicons, registry `https://shadcn-svelte.com/registry`) keeping the
  existing `#lib` alias scheme. The full registry catalog was installed with
  `shadcn-svelte add --all` into `apps/web/src/lib/components/ui/` (60
  components). Component sources are vendored and owned by this repo.
- Dark mode uses `mode-watcher`. `ModeWatcher` is mounted in the design-system
  layout only for now; the app-root mount arrives with the rebuild layout.
- The catalog lives at `/design-system`: a single page with a sticky section
  nav (foundations, actions, forms, navigation, overlays, feedback, data,
  layout, chat/utility), interactive demos throughout, and a demo form that
  submits through the `settle` Result bridge and reports via sonner —
  modelling the ADR 0002 presentation pattern. The route is **dev-only**:
  its `+layout.server.ts` returns 404 when `dev` is false. No hooks changes
  were needed; the terms gate only covers workspace paths.
- Verification (2026-12-11): `svelte-check` reports zero errors in the
  design-system files; the e2e smoke spec (then at
  `apps/web/test/e2e/design-system.e2e.ts`, self-skipping on production
  builds where the route 404s) passed against a standalone Vite harness
  rendering the same page, with light/dark screenshots inspected. The spec
  was later removed with the rest of the e2e suite on this branch. The full
  app dev server and production build remain blocked by the pre-existing
  Phase 5 baseline (core imports Prisma enums dropped from the finalized
  schema), unrelated to this change — the production build fails only on
  those baseline errors.
- The static preservation artifacts at repo-root `public/` (showcase HTML,
  preset files, IBM Plex copies) were deleted after verification. The preset
  stays reproducible from code `b1FQgLzTM` plus this ADR.

## Considered options

- **Official CLI `init` with preset code** — rejected: interactive prompts and
  wholesale rewrites in an agent shell. Hand-applying the preserved preset
  files is deterministic; the CLI is used for `add` only.
- **Core-only or minimal component set** — rejected in favour of the full
  catalog. Vendored registry source costs little now and avoids repeat
  decisions per component during the rebuild.
- **Always-on public or Admin-only catalog route** — rejected: a component
  catalog needs no production exposure and no session. Dev-only 404 keeps it
  out of production builds entirely.
- **Custom dark-mode toggle** — rejected: `mode-watcher` is the official
  companion (system preference, FOUC-free).
- **Keep the static showcase artifacts** — rejected: duplicated theme copies
  drift. Deleted once the route was verified.
- **Hand-written components** — rejected: full drift from the registry for no
  benefit.

## Consequences

- Rebuild features consume primitives from `src/lib/components/ui/` and add
  more via `shadcn-svelte add <component>`. Never hand-edit generated
  component internals to fix type errors; showcase-side adjustments (for
  example containing the fixed-position sidebar inside its demo box) live in
  the catalog page, not in components.
- Generated `ui/` files currently produce upstream type errors under this
  repo's tsgo setup (21 diagnostic blocks). They are treated as vendored
  code; the repo-wide check baseline already includes the Phase 5 core
  errors, and this ADR does not attempt to make the baseline green.
- `src/app.css` replaces the old custom Catalyst theme (Libre Franklin,
  hand-rolled semantic tokens). It remains recoverable from git history if
  the rebuild revisits design tokens.
- The e2e spec ran against the vite dev server at acceptance. It was later
  removed with the rest of the e2e suite. A minimal smoke spec now lives in
  `apps/web/test/e2e/smoke.e2e.spec.ts` and runs against the Vite dev server.
  The route 404s in production by design, so e2e stays on the dev server.
