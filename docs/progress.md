# Progress

Last updated: 2026-11-11

This page records the current implementation state. Update it when a milestone changes.

## Status

| Area | Status | Notes |
| --- | --- | --- |
| Architecture and planning docs | Draft for school review | Architecture, planning, requirements, role matrix, glossary, and decisions. The school must sign off |
| Admin page plan | Draft for school review | `docs/admin-pages.md` covers the admin route map and page anatomy. The school must sign off |
| Core package rename | Done | `packages/core` replaces `packages/api` |
| Shared foundation | Done | Actor, errors, database service, and `AppLayer` |
| Identity slice | Done | Reference slice for every module |
| Database schema | Applied to dev | SectionCourse, company suspension, weekly report revisions, archive reason, and the invariants. Migrations applied to the Neon dev database |
| Web runtime bridge | Done | Runtime, actor resolver, and action mapper |
| Academics | Not started | Programs, terms, sections, section courses, adviser assignments, and one active term |
| Organizations | Not started | Company, membership, supervisor, MOA |
| Verification | Not started | Cases, documents, decisions |
| Internships | Not started | Postings, requirements, slots |
| Applications | Not started | Applications, interviews, offers |
| Placements | Not started | Placement, hours, weekly reports, evaluations, completion |
| Documents | Not started | Upload, scan, signed access |
| Notifications | Not started | Email, preferences |
| Audit | Not started | Event writer and admin view |
| Reporting | Not started | Read models and dashboards |
| Automated tests | Not started | No test runner configured |

## Current milestone

The foundation, the identity slice, and the schema follow-ups are complete. The schema has the section course model, company suspension, weekly report revisions, the archive reason, and the invariants. The planning documents and the admin page plan await school review. The next milestone covers the admin bootstrap, route guards, and the academics slice.

## Done when

- `packages/core` builds and exports the identity facade.
- `bun run db:generate` succeeds.
- The admin bootstrap creates two named admins and forces a password change.
- The dashboard resolves an actor through the runtime.
- A role assignment writes an audit row in one transaction.
- `bun run check` and `bun run check-types` pass.

## Known gaps

- No bootstrap path for the first admin. `assignRole` needs an existing admin. The CLI bootstrap has no code yet.
- The must-change password flag exists in the schema. No code reads it.
- The actor resolves the one active role assignment. A person with two roles needs two accounts.
- No MFA. The first release uses password sign-in only.
- No permission matrix editor.
- No term, section, section course, or adviser assignment management.
- No admin route exists. The plan lives in `docs/admin-pages.md`.
- No route group guards. The dashboard only displays the role.
- No test runner and no automated tests.
- No worker for the outbox.
- No dependency rule check for the layer boundaries.
- The five role journeys have no end-to-end tests.
- The planning, requirements, and admin page docs need school review.
- The partial index `term_one_active_key` is migration-only. A direct `prisma db push` can drop it. The role assignment FK comes from the `UserRoleAssignment.user` relation.

## 2026-11-12 — Admin pages built

- Five parallel lanes built the admin workspace. Shell, people, academics, companies, and reports slices merged into main.
- All 30 admin routes exist under `/admin`. The sidebar links each route. The layout guards the admin role.
- New core modules: academics, organizations, placements, verification. Each module exposes a public facade. The app layer merges all five layers.
- New web helpers: `loadAdminActor`, `requireAdmin`, report definitions with CSV export.
- Reports lane produced no files, so integration built the reports slice. Academics lane output was unusable, so integration reviewed and merged its files by hand.
- Archive and data requests are stubs. The retention pass and the privacy pass will fill them.
- `bun run check` and `bun run check-types` pass with zero errors.

## 2026-11-12 — Database command repair

- `bun db:migrate` runs `prisma migrate dev` without the Turbo terminal UI.
- `bun db:migrate:prod` runs `prisma migrate deploy` with a production URL from the environment. It prefers `DATABASE_URL_UNPOOLED` and refuses the development host.
- I reset the dev database and restored its rows. The schema now declares the role assignment relation, so `migrate dev` keeps the FK.
- `scripts/patch-auth-schema.ts` restores the custom fields after `auth:generate`.
- Removed the `db:push` scripts. Use `bun db:migrate` for schema changes.
