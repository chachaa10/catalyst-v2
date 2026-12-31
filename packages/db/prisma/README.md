---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Database changes

Rehearse migrations on a disposable copy.

Keep earlier records and decision snapshots. Earlier approvals, accreditation, and time entries are not signed WAR or recruitment evidence. Do not infer hours targets from legacy values or the synthetic seed.

## Seed targets

- `bun run db:seed` loads the development reference data, scenario accounts, policies and, on a local database, the demo volume.
- `bun run db:seed:prod` loads only the minimum production data: the institution, 13 programs, requirements, skills, feature flags and system settings. It provisions or reuses the Admin from the supplied environment variables and links that Admin to the institution. It skips policies, academic terms, sections, the development Adviser, scenario records, demo data and development credentials. Existing records are not deleted.
