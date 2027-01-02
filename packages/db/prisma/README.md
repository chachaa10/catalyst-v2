---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Database changes

Rehearse migrations on a disposable copy.

Keep earlier records and decision snapshots. Earlier approvals, accreditation, and time entries are not signed WAR or recruitment evidence. Do not infer hours targets from legacy values or the synthetic seed.

## Seed targets

Every seed clears existing public data before loading the selected dataset. Each seed command prompts for the seed Admin email and password. The production Admin handover mode does not clear existing data. Production seed commands require typing `yes` to confirm before replacing data.

- `bun run db:seed:many` loads the development reference data, scenario accounts, policies and, on a local database, the demo volume. `bun run db:seed` is an alias.
- `bun run db:seed:minimum` loads only the minimum development data: the institution, 13 programs, requirements, skills, skill aliases, feature flags, system settings and the development Admin. It skips policies, academic terms, sections, the development Adviser, scenario records and demo data.
- `bun run db:seed:minimum:prod` loads only the minimum production data: the institution, 13 programs, requirements, skills, feature flags and system settings. It prompts for the Admin email and password, provisions or reuses that Admin, and links the Admin to the institution. Set `SEED_ADMIN_GIVEN_NAME` and `SEED_ADMIN_SURNAME` to override the default Admin name. It clears existing public data and skips policies, academic terms, sections, the development Adviser, scenario records, demo data and development credentials. `bun run db:seed:prod` is an alias.
- `bun run db:seed:many:prod` clears existing public data and loads the full synthetic development dataset against the production target. It includes development accounts and the demo volume, so use it only on a disposable production-like database.
