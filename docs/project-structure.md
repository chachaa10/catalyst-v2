# Project structure

Catalyst is a Bun and Turborepo monorepo. One deployable application serves one school. The structure below describes the current tree on this branch. The presentation rebuild follows ADR 0002. Only the design-system catalog route exists as a page. The other route groups hold no files yet.

## Tree

```text
apps/
  web/                  SvelteKit app
    static/             catalyst logo, IBM Plex and Libre Franklin fonts
    src/
      lib/
        components/     app types and ui/ design system primitives (ADR 0003)
        features/
          design-system/  catalog model, remote function, section components
            model.svelte.ts     runes Presentation Model for the catalog page
            catalog.remote.ts   submitDemoName remote command (Effect Schema)
            components/         Passive View sections plus catalog shell
        server/         server bridge, runtime, ojt extract services
        ojt/            pure OJT logic and unit tests
        settle.ts       Settled<T> result bridge for browser code
      routes/
        design-system/  dev-only component catalog (the only route with files)
    test/
      integration/      integration boilerplate (<name>.integration.test.ts)
      e2e/              Playwright boilerplate (<name>.e2e.spec.ts)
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
      seed.ts           seed entry point
  auth/                 Better Auth configuration
docs/
  adr/                  architecture decision records
  agents/               agent process docs (issues, labels, local sign-in)
  requirements/         frozen finalized specs (DBML is source of truth)
  project-structure.md  this file
openspec/               OpenSpec config only. No specs or changes exist yet.
public/                 catalyst logos and favicon at the repo root
scripts/                repo scripts
```

## Core slices

Each module in `packages/core/src/modules/` is one vertical slice. The twelve slices are `academics`, `applications`, `audit`, `documents`, `identity`, `internships`, `notifications`, `organizations`, `placements`, `reporting`, `students`, and `verification`. Each slice has the same shape:

```text
<module>/
  domain/          rules and invariants, Effect signatures throughout
  application/     use cases and ports (application/ports/)
  persistence/     Prisma adapters behind the ports
  <module>.contract.ts   Effect Schema wire DTOs (Encoded and Type), where the slice has a contract
  <module>.public.ts     the only surface other slices may import
  <module>.layer.ts      the slice Effect Layer
```

Slice folders hold no `test/` folder. Unit tests live next to the code. Most sit in `apps/web/src/lib/<area>/test/`. Integration boilerplate lives in `apps/web/test/integration/`. E2E boilerplate lives in `apps/web/test/e2e/`.

## Layer locations

The six layers from ADR 0002 map to folders like this:

| Layer | Location |
| --- | --- |
| Passive View | `.svelte` components in a feature `components/` folder; first instance is `apps/web/src/lib/features/design-system/components/` |
| Presentation Model | runes classes at `apps/web/src/lib/features/<name>/model.svelte.ts`; first instance is `apps/web/src/lib/features/design-system/model.svelte.ts` |
| Design system primitives | `apps/web/src/lib/components/ui/` (shadcn-svelte preset b1FQgLzTM, ADR 0003); catalog at the dev-only `/design-system` route |
| Transport Boundary | remote functions beside the feature model (`apps/web/src/lib/features/design-system/catalog.remote.ts`); server bridge in `apps/web/src/lib/server/`. No `+server.ts` endpoints survive on this branch. |
| Application Use Cases | `<slice>/application/` in `packages/core` |
| Domain | `<slice>/domain/` in `packages/core` |
| Infrastructure | `<slice>/persistence/` in `packages/core`; schema and client in `packages/db` |

## Rules

- Import only `<module>.public.ts` facades across slice boundaries. Never import slice internals or generated Prisma types.
- Keep Prisma adapters in the owning slice. `packages/db` holds schema, migrations, and the generated client only.
- Keep Effect on the server side only. Browser code uses `settle` results and never imports the server runtime.
- Keep route files thin. A route composes a feature and wires its model. Logic lives in the model or the use case.
- Lint enforces the layer import boundaries. See `oxlint.config.ts`.
