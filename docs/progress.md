# Progress

Last updated: 2026-11-11

This page records the current implementation state. Update it when a milestone changes.

## Status

| Area | Status | Notes |
| --- | --- | --- |
| Architecture and planning docs | Done | Architecture, planning, requirements, role matrix, glossary, and decisions |
| Admin page plan | Done | `docs/admin-pages.md` covers the admin route map and page anatomy |
| Core package rename | Done | `packages/core` replaces `packages/api` |
| Shared foundation | Done | Actor, errors, database service, and `AppLayer` |
| Identity slice | Done | Reference slice for every module |
| Database schema | Done | All domain schema files generated. No migration applied |
| Web runtime bridge | Done | Runtime, actor resolver, and action mapper |
| Academics | Not started | Programs, terms, sections, adviser assignments |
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

The foundation, the identity slice, the planning documents, the admin page plan, and the Prisma schema are complete. The DBML diagram lives in `docs/database.dbml`. The next milestone covers the database migration and the academics slice.

## Done when

- `packages/core` builds and exports the identity facade.
- `bun run db:generate` succeeds.
- The dashboard resolves an actor through the runtime.
- A role assignment writes an audit row in one transaction.
- `bun run check` and `bun run check-types` pass.

## Known gaps

- No bootstrap path for the first admin. `assignRole` needs an existing admin.
- No foreign key from `user_role_assignment` to `user`.
- No partial unique index on active role grants. The use case checks duplicates, but concurrent requests can race.
- The actor resolves the one active role assignment. A person with two roles needs two accounts.
- No permission matrix editor.
- No term, section, or adviser assignment management.
- No admin route exists. The plan lives in `docs/admin-pages.md`.
- No route group guards. The dashboard only displays the role.
- No test runner and no automated tests.
- No worker for the outbox.
- No dependency rule check for the layer boundaries.
- The five role journeys have no end-to-end tests.
- The planning and requirements docs need school review.
- No migration ran against a database. The schema is valid, and the database holds no schema changes.
