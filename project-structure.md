# Project structure

Catalyst is a Bun and Turborepo monorepo. One deployable application serves one school. The structure below describes the current tree on this branch. The SvelteKit UI is removed. The branch holds services, persistence, and transport endpoints only. The presentation rebuild follows ADR 0002.

## Tree

```text
apps/
  web/                  SvelteKit app, services only on this branch
    public/             design-system.html, IBM Plex fonts, catalyst.dbml viewer copy
    src/
      lib/
        server/         server bridge, runtime, ojt extract services
        ojt/            pure OJT logic and unit tests
        settle.ts       Settled<T> result bridge for browser code
      routes/
        api/            +server.ts endpoints (external consumers only)
packages/
  core/                 vertical slice modules (see below)
    src/
      modules/          one slice per business area
      shared/           shared kernel code
      layers.ts         composed Effect Layers for all slices
  db/                   Prisma schema, migrations, generated client, seed
    prisma/
      schema/           Prisma schema files
      migrations/       migration chain
      seed-parts/       governance, academics, scenario seed modules
  auth/                 Better Auth configuration
docs/
  adr/                  architecture decision records
  agents/               agent process docs (issues, labels, toolchain)
  requirements/         frozen finalized specs (DBML is source of truth)
e2e-ui-quarantine/      Playwright UI specs held from the previous UI
openspec/               OpenSpec change artifacts
performance-benchmarks/ benchmark scripts and results
refs/                   short reference notes (Effect guidance)
scripts/                repo scripts
```

## Core slices

Each module in `packages/core/src/modules/` is one vertical slice. The twelve slices are `academics`, `applications`, `audit`, `documents`, `identity`, `internships`, `notifications`, `organizations`, `placements`, `reporting`, `students`, and `verification`. Each slice has the same shape:

```text
<module>/
  domain/          rules and invariants, Effect signatures throughout
  application/     use cases and ports (application/ports/)
  persistence/     Prisma adapters behind the ports
  <module>.contract.ts   Effect Schema wire DTOs (Encoded and Type)
  <module>.public.ts     the only surface other slices may import
  <module>.layer.ts      the slice Effect Layer
  test/            unit and integration tests for the slice
```

## Layer locations

The six layers from ADR 0002 map to folders like this:

| Layer | Location |
| --- | --- |
| Passive View | `.svelte` components in a feature `components/` folder (rebuild target, not yet created) |
| Presentation Model | runes classes at `apps/web/src/lib/features/<name>/model.svelte.ts` (rebuild target) |
| Design system primitives | `apps/web/src/lib/components/ui/` (shadcn-svelte preset b1FQgLzTM, ADR 0003); catalog at the dev-only `/design-system` route |
| Transport Boundary | remote functions in routes, `+server.ts` for external consumers, bridge in `apps/web/src/lib/server/` |
| Application Use Cases | `<slice>/application/` in `packages/core` |
| Domain | `<slice>/domain/` in `packages/core` |
| Infrastructure | `<slice>/persistence/` in `packages/core`; schema and client in `packages/db` |

## Rules

- Import only `<module>.public.ts` facades across slice boundaries. Never import slice internals or generated Prisma types.
- Keep Prisma adapters in the owning slice. `packages/db` holds schema, migrations, and the generated client only.
- Keep Effect on the server side only. Browser code uses `settle` results and never imports the server runtime.
- Keep route files thin. A route composes a feature and wires its model. Logic lives in the model or the use case.
- Lint enforces the layer import boundaries. See `oxlint.config.ts`.

## Root files

| File | Purpose |
| --- | --- |
| `AGENTS.md` | agent instructions, Effect-first rule |
| `CODING_STANDARDS.md` | review standards |
| `DESIGN.md` | visual direction for the rebuild |
| `PRODUCT.md` | product brief |
| `README.md` | repo overview and commands |
| `package.json` | workspace scripts and the dependency catalog |
| `docker-compose.yml` | local Postgres service |
| `turbo.json`, `bun.lock` | task graph and lockfile |
