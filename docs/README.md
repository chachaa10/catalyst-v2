# Documentation

Source and tests define what Catalyst does today. These documents explain why, record what the school needs, and point to the implementation. Do not copy a schema, permission matrix, route inventory, or token table into Markdown.

## Product and pilot

- [Product brief](../PRODUCT.md) and [design direction](../DESIGN.md)
- [LCC OJT workflow](shared/lcc-ojt-workflow.md) and [glossary](shared/glossary.md)
- [Recruitment decisions](shared/recruitment.md) and [school operations](shared/school-operations.md)
- [Pilot readiness](shared/pilot-readiness.md), [official form review](shared/lcc-ojt-template-review.md), and [privacy release gate](shared/privacy-and-terms.md)
- [Internship matching proposal](design/shared/matching.md) — not implemented

## Engineering

- [Architecture](architecture.md), [design decisions](design/shared/design-decisions.md), and [coding standards](../CODING_STANDARDS.md)
- [Frozen schema spec](requirements/catalyst.dbml) ([`views.sql`](requirements/views.sql)), [Phase 0 delta manifest](phase0-delta-manifest.md), and [ADR 0001](adr/0001-incremental-schema-sync.md) — incremental migration strategy
- [UI system](ui-system.md) and [data path policies](data-path-policies.md)
- [Local setup and deployment](../README.md), [database changes](../packages/db/prisma/README.md), and [reference module](../packages/core/src/modules/identity/README.md)
- [Domain docs](agents/domain.md), [local sign-in](agents/dev-login.md), [toolchain](agents/toolchain.md), [issue tracker](agents/issue-tracker.md), and [triage labels](agents/triage-labels.md)

## Find the current behavior

| Question | Source |
| --- | --- |
| What pages and forms exist? | [Web routes](../apps/web/src/routes) and [browser tests](../apps/web/test/e2e) |
| Who can do what? | [Role grants](../packages/core/src/modules/identity/domain/permissions.ts) and the record checks and tests in each [module](../packages/core/src/modules) |
| What can a module expose? | [Core package exports](../packages/core/package.json) and each module's public facade |
| What does the database store? | [Prisma schema](../packages/db/prisma/schema) and [SQL migrations](../packages/db/prisma/migrations) |
| Which UI primitives and tokens exist? | [UI components](../apps/web/src/lib/components/ui) and [app stylesheet](../apps/web/src/app.css) |
| Which commands exist? | [Root package scripts](../package.json) and [web package scripts](../apps/web/package.json) |

Keep each decision in one place. Label unimplemented proposals as such. Do not put secrets or real personal data in documentation. Use Git history for retired plans and session logs.
