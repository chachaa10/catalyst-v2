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
- Applied the schema follow-ups. Added SectionCourse, company suspension, weekly report revision, archive reason, verification reopen, and the must-change flag. Added the active term index and the role assignment FK. Applied the migrations to the Neon dev database.

## Verification

- The docs use the agreed terms and decisions.
- The requirements cover the five roles, the section and section course model, and the full OJT lifecycle.
- The docs state the accepted password risk.
- The docs use the program, section, section course, and student model.
- I applied the migrations to the Neon dev database. The schema holds SectionCourse, company suspension, weekly report revisions, the archive reason, and the invariants.
- `bunx prisma validate` passes. `bun run db:generate` succeeds. The generated client includes `SECTION`.
- `bun run check` and `bun run check-types` pass.
- `bunx @dbml/cli docs/database.dbml --postgres` exports SQL without error.

## Next steps

1. Review the planning and requirements docs with the school.
2. Build the one-time CLI admin bootstrap with two named admins and a must-change flag.
3. Build the data for the placeholder student, auditor, and adviser dashboards.
4. Add a test runner and tests for the identity slice.
5. Add the outbox worker.
6. Build the academics slice with sections and section courses. Then build the organizations slice.
7. Add a dependency rule check for the layer boundaries.
8. Fill the Phase A admin pages with live data.

## Traps

- Better Auth generates `auth.prisma`. The `auth:generate` script runs `scripts/patch-auth-schema.ts` to restore `mustChangePassword` and the `roleAssignments` relation. Keep those fields in the patch script.
- The root `+layout.server.ts` resolves the session and actor. Each role group `+layout.server.ts` calls `guardRole`. Do not query the session again in a role page.
- The five role dashboards are placeholders. The cards show zero or a dash. Do not treat them as live data.
- The app needs email verification when SMTP is configured. The login route returns 403 with `EMAIL_NOT_VERIFIED`. The signup route returns only the user, not the session cookie. The user must verify before sign-in.
- Existing unverified accounts need to verify by email before sign-in. The login page has a resend button.
- The dev SMTP can take 5 to 9 seconds to send a verification or reset email. Do not set a short client timeout.
- `/dashboard` redirects each verified actor to the role home. Do not add a second dashboard.
- Keep Prisma imports inside `persistence/`.
- Resolve `studentId` from `userId`. Do not read it from a form.
- Use one transaction for a state change and its audit row.
- Do not add a second business path in oRPC.
- Do not create a Prisma client in a module.
- The writing checker rejects semicolons in Markdown and Svelte files. Use short sentences.
- The DBML file is a visualization. Regenerate it after a schema change.
- The repository has no `db:push` script. A direct `prisma db push` can drop the migration-only partial index `term_one_active_key`.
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
- The schema matches the decisions. The partial index `term_one_active_key` is migration-only. The role assignment FK comes from the `UserRoleAssignment.user` relation.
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
