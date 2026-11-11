# Handoff

Last updated: 2026-11-11

## Session goal

Complete the planning documents, the Prisma schema, the DBML diagram, and the admin page plan for the OJT portal.

## Completed

- Wrote `docs/planning.md`.
- Wrote `docs/requirements.md`.
- Updated `docs/domain-glossary.md`.
- Updated `docs/decisions.md` with ADR-009 to ADR-014.
- Wrote the Prisma schema for 39 models across the domain files.
- Updated the identity scope map for `SECTION`.
- Added `docs/database.dbml` with 39 tables, 57 references, and 13 groups.
- Added the Database diagram row to `docs/README.md`.
- Documented the section model and the admin account interfaces.
- Updated `docs/role-matrix.md`.
- Wrote `docs/admin-pages.md` with the admin route map, page anatomy, states, and phases.
- Updated `docs/README.md`.
- Updated `docs/progress.md`.
- Updated `docs/agents/domain.md`.
- Fixed the stale links in `docs/agents/domain.md`.

## Verification

- The docs use the agreed terms and decisions.
- The requirements cover the five roles, the section model, and the full OJT lifecycle.
- The docs state the accepted password risk.
- The only code change is the identity scope map for `SECTION`. No business logic changed.
- `bunx prisma validate` passes. `bun run db:generate` succeeds. The generated client includes `SECTION`.
- `bun run check` and `bun run check-types` pass.
- `bunx @dbml/cli docs/database.dbml --postgres` exports SQL without error.

## Next steps

1. Review the planning and requirements docs with the school.
2. Add a seed script or a one-time bootstrap path for the first admin.
3. Add route groups and guards for the five roles.
4. Add a test runner and tests for the identity slice.
5. Add a partial unique index and a foreign key for `user_role_assignment`.
6. Add the outbox worker.
7. Build the academics slice with sections and adviser assignments. Then build the organizations slice.
8. Add a dependency rule check for the layer boundaries.
9. Apply the schema to a development database with `bun run db:migrate` or `bun run db:push`.
10. Build the admin shell and the Phase A pages from `docs/admin-pages.md`.

## Traps

- Better Auth generates `auth.prisma`. Do not edit it by hand.
- Keep Prisma imports inside `persistence/`.
- Resolve `studentId` from `userId`. Do not read it from a form.
- Use one transaction for a state change and its audit row.
- Do not add a second business path in oRPC.
- Do not create a Prisma client in a module.
- The writing checker rejects semicolons in Markdown and Svelte files. Use short sentences.
- The DBML file is a visualization. Regenerate it after a schema change.
- `prisma validate` checks the schema. It does not apply a migration.
- The initial password is public by design. The school accepted the risk.

## Review points

- The OJT manual is missing. It may change the hour rules and the document list.
- The admin page plan is a draft. The school review may change the page set.
- The initial password is public by design. A later release should force a change.
- The schema is complete, but no migration ran against a database.
- The code holds the program and course lists. The school can review this choice each term.
- The employer opens the accreditation case. The school can review this choice after the pilot.
- The first release uses email only. The school can add in-app messages later.
- The first release includes no journal. The school can add it later.
- The first release includes no official grade. The school keeps the grade in the school system.
