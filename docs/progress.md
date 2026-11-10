# Progress

Last updated: 2026-11-10

This page records the current implementation state. Update it when a milestone changes.

## Status

| Area | Status | Notes |
| --- | --- | --- |
| Architecture docs | Done | Architecture, role matrix, glossary, and decisions |
| Core package rename | Done | `packages/core` replaces `packages/api` |
| Shared foundation | Done | Actor, errors, database service, and `AppLayer` |
| Identity slice | Done | Reference slice for every module |
| Database schema | Done | Identity and audit schema files generated |
| Web runtime bridge | Done | Runtime, actor resolver, and action mapper |
| Academics | Not started | Programs, terms, cohorts |
| Organizations | Not started | Company, membership, supervisor, MOA |
| Verification | Not started | Cases, documents, decisions |
| Internships | Not started | Postings, requirements, slots |
| Applications | Not started | Applications, interviews, offers |
| Placements | Not started | Placement, hours, journals, evaluations |
| Documents | Not started | Upload, scan, signed access |
| Notifications | Not started | Email, in-app, preferences |
| Audit | Not started | Event writer and admin view |
| Reporting | Not started | Read models and dashboards |
| Automated tests | Not started | No test runner configured |

## Current milestone

The foundation and the identity slice are complete. The next milestone covers academics and organizations. These slices unblock student profiles and company onboarding.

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
- The active actor is the latest active grant. The UI cannot switch between roles or scopes.
- No route group guards. The dashboard only displays the role.
- No test runner and no automated tests.
- No worker for the outbox.
- No dependency rule check for the layer boundaries.
- The five role journeys have no end-to-end tests.
- The team did not run `bun run db:push`. It needs a reachable database.
