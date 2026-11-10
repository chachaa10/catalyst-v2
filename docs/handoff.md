# Handoff

Last updated: 2026-11-10

## Session goal

Create the architecture documents and scaffold the first vertical slice.

## Completed

- Wrote `docs/architecture.md`.
- Wrote `docs/role-matrix.md`.
- Wrote `docs/domain-glossary.md`.
- Wrote `docs/decisions.md`.
- Added the document index entries.
- Renamed `packages/api` to `packages/core`.
- Added the shared actor, error type, database service, and `AppLayer`.
- Added the identity slice with domain rules, two use cases, a port, a Prisma adapter, a Zod contract, and a public facade.
- Added `identity.prisma` and `audit.prisma`. Ran `bun run db:generate`.
- Added the server runtime, actor resolver, and action result mapper.
- Updated the dashboard load to resolve the actor.
- Added the identity module README.
- Fixed the repository lint errors.

## Verification

- `bun run db:generate` passed.
- `bun run check` passed on 156 files.
- `bun run check-types` passed. `svelte-check` reported 0 errors and 0 warnings.
- The team did not run `bun run db:push`. It needs a reachable database.

## Next steps

1. Add a seed script or a one-time bootstrap path for the first admin.
2. Add route groups and guards for the five roles.
3. Add a test runner and tests for `validateRoleScope`, `assignRole`, and the repository transaction.
4. Add a partial unique index and a foreign key for `user_role_assignment`.
5. Add the outbox worker.
6. Build the academics and organizations slices.
7. Add a dependency rule check for the layer boundaries.

## Traps

- Better Auth generates `auth.prisma`. Do not edit it by hand.
- Keep Prisma imports inside `persistence/`.
- Resolve `studentId` from `userId`. Do not read it from a form.
- Use one transaction for a state change and its audit row.
- Do not add a second business path in oRPC.
- Do not create a Prisma client in a module.
- The writing checker rejects semicolons in Markdown and Svelte files. Use short sentences.

## Open questions

- Does the institution need one tenant or many tenants?
- Does a student apply with one active program or more than one?
- Does the auditor verify each posting or only each company?
- Which document types need a retention policy?
- Does the school need a co-branded portal for each company?
