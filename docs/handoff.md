# Handoff

Last updated: 2026-11-11

## Session goal

Review the planning documents, resolve the open decisions, and update the docs for the OJT portal.

## Completed

- Wrote `docs/planning.md`.
- Wrote `docs/requirements.md`.
- Updated `docs/domain-glossary.md`.
- Updated `docs/decisions.md` with ADR-009 to ADR-014.
- Wrote the Prisma schema for 39 models across the domain files.
- Updated the identity scope map for `SECTION`.
- Added `docs/database.dbml` with 39 tables, 57 references, and 13 groups.
- Added the Database diagram row to `docs/README.md`.
- Documented the old section model and the admin account interfaces. ADR-017 replaces the section model.
- Updated `docs/role-matrix.md`.
- Wrote `docs/admin-pages.md` with the admin route map, page anatomy, states, and phases.
- Updated `docs/README.md`.
- Updated `docs/progress.md`.
- Updated `docs/agents/domain.md`.
- Fixed the stale links in `docs/agents/domain.md`.
- Resolved the 11 review questions with the school.
- Added ADR-015 (two named admins and the CLI bootstrap), ADR-016 (adviser of record), and ADR-017 (section and course hierarchy). Marked ADR-014 superseded.
- Updated `docs/requirements.md`, `docs/role-matrix.md`, `docs/domain-glossary.md`, `docs/planning.md`, `docs/admin-pages.md`, `docs/progress.md`, `README.md`, `PRODUCT.md`, and `docs/README.md`.
- Deferred MFA. Added one active term, company suspension, weekly report revisions, the archive reason, and the reopen to submitted flow.

## Verification

- The docs use the agreed terms and decisions.
- The requirements cover the five roles, the section and section course model, and the full OJT lifecycle.
- The docs state the accepted password risk.
- The docs use the program, section, section course, and student model.
- No schema change in this session. The schema still needs the SectionCourse model and the related updates.
- The only code change is the identity scope map for `SECTION`. No business logic changed.
- `bunx prisma validate` passes. `bun run db:generate` succeeds. The generated client includes `SECTION`.
- `bun run check` and `bun run check-types` passed before this docs review. This session did not rerun them. The local install lacks `ultracite`.
- `bunx @dbml/cli docs/database.dbml --postgres` exports SQL without error.

## Next steps

1. Review the planning and requirements docs with the school.
2. Build the one-time CLI admin bootstrap with two named admins and a must-change flag.
3. Add route groups and guards for the five roles.
4. Add a test runner and tests for the identity slice.
5. Add a partial unique index and a foreign key for `user_role_assignment`. Add a partial unique index for the one active term.
6. Add the `SectionCourse` model. Update `Section`, `CourseEnrollment`, and `Placement` to use the section course and the adviser of record.
7. Add the company `suspended` state, the weekly report revision and `superseded` state, the archive reason, and the reopen to `submitted` flow. Remove the verification `reopened` state.
8. Add the outbox worker.
9. Build the academics slice with sections and section courses. Then build the organizations slice.
10. Add a dependency rule check for the layer boundaries.
11. Apply the schema to a development database with `bun run db:migrate` or `bun run db:push`.
12. Build the admin shell and the Phase A pages from `docs/admin-pages.md`.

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
- The student initial password is public by design. The school accepted the risk. The admin bootstrap forces a change.
- A section holds many section courses. The section course holds the adviser. Do not add an adviser to the section.
- The placement keeps the adviser of record. A later section course adviser change does not move existing placements.
- MFA is not in the first release. Do not add an MFA gate to the admin routes.
- The verification reopen returns to `submitted`. Do not use the `reopened` state.

## Review points

- The OJT manual is missing. It may change the hour rules and the document list.
- The admin page plan is a draft. The school review may change the page set.
- The student initial password is public by design. A later release should force a change.
- The schema exists, but it does not match the new decisions. No migration ran against a database.
- The school confirms the section and course model.
- The first release has two named admins. MFA comes later.
- Only one term is active at a time.
- The admin can suspend a company with a reason.
- A late entry creates a weekly report revision.
- The archive record holds a reason.
- The code holds the program and course lists. The school can review this choice each term.
- The employer opens the accreditation case. The school can review this choice after the pilot.
- The first release uses email only. The school can add in-app messages later.
- The first release includes no journal. The school can add it later.
- The first release includes no official grade. The school keeps the grade in the school system.
