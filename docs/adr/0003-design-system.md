---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# ADR 0003: shadcn-svelte design system with a dev-only catalog route

- **Status:** Accepted (design-system grilling, 2026-12-11)

## Decision

Adopt shadcn-svelte with the preserved preset (`b1FQgLzTM`: style nova, baseColor neutral, iconLibrary hugeicons, radius 0.625rem, blue primary `#1447e6` light and `#193cb8` dark).

- `apps/web/src/app.css` uses the preset theme, self-hosted IBM Plex Sans and IBM Plex Mono under `apps/web/static/fonts/` with OFL licenses, and a `--font-mono` theme token.
- `apps/web/components.json` uses the preset config, registry `https://shadcn-svelte.com/registry` and the `#lib` alias scheme. The full registry catalog lives in `apps/web/src/lib/components/ui/` (60 components). Component sources are vendored and owned by this repo.
- Dark mode uses `mode-watcher`, mounted in the app layout.
- The catalog lives at `/design-system`: one page with a sticky section nav (foundations, actions, forms, navigation, overlays, feedback, data, layout, chat and utility), interactive demos, and a demo form that submits through `settle` and reports via sonner. The route is dev-only and its layout returns 404 when `dev` is false.

## Considered options

- **Official CLI `init` with preset code** - rejected: interactive prompts and wholesale rewrites in an agent shell. Hand-apply the preset and use the CLI for `add` only.
- **Core-only component set** - rejected: the full catalog costs little now and avoids repeat decisions during the rebuild.
- **Public or Admin-only catalog route** - rejected: a component catalog needs no production exposure. A dev-only 404 keeps it out of production.
- **Custom dark-mode toggle** - rejected: `mode-watcher` is the official companion and avoids FOUC.
- **Hand-written components** - rejected: drift from the registry for no benefit.

## Consequences

- Features consume primitives from `src/lib/components/ui/` and add more with `shadcn-svelte add <component>`. Do not hand-edit generated component internals to fix type errors. Showcase adjustments live in the catalog page.
- Generated `ui/` files are treated as vendored code.
- `src/app.css` replaces the old custom Catalyst theme. The old theme remains in git history.
- The catalog e2e runs against the Vite dev server. The route returns 404 in production by design.
