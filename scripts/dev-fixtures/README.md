---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Development verification fixtures

These SQL files are for isolated office verification databases only. They are not production seed data and must not be applied to shared or production databases.

## Placement office verification (`m2-placement-verification.sql`)

Target: the Placement office database (`postgresql://postgres:postgres@127.0.0.1:5434/neondb`), after the normal scenario seed.

It removes and recreates only synthetic `m2-*` fixtures: prior and current placements, requirement submissions and versions, weekly reports, time records, placement change requests, announcements, files, and requirement templates for the scenario student. It does not edit Prisma schema or seed files.

```sh
psql "postgresql://postgres:postgres@127.0.0.1:5434/neondb" -v ON_ERROR_STOP=1 -f scripts/dev-fixtures/m2-placement-verification.sql
```

Add new fixture files here when browser verification needs repeatable synthetic records. Keep cleanup scoped to the fixture prefix and document the target database.
