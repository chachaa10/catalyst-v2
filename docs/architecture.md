# Architecture

Catalyst is a modular monolith for internships and school OJT records. It serves five roles: Student, Employer, Company Auditor, Admin, and OJT Adviser. The [LCC OJT workflow](shared/lcc-ojt-workflow.md) defines first-release behavior. This document defines the system structure and design rules, not the list of features that exist in code.

The system is one deployable. It uses Vertical Slice Architecture inside the business package. The presentation layer stays in the SvelteKit app. The database layer stays in the database package.

## Goals

- Keep one deployable and one database.
- Give each capability one owner.
- Make a slice easy to find, test, and change.
- Keep role checks and invariants in the business layer.
- Keep SvelteKit actions thin.
- Keep database details out of the domain and the UI.

## Decision

Use a modular monolith with vertical slices.

Do not create global `domain`, `application`, or `infrastructure` folders. Put the layers inside each module. A slice contains its domain model, use cases, ports, persistence adapters, contract, and public facade.

The alternative is a layered monolith with global folders. That shape hides module boundaries. A change to one feature touches many folders. It also lets any module import any repository.

## Target tree

The identity slice exists. The other module folders show the planned layout.

```text
catalyst-v2/
├── apps/
│   └── web/
│       └── src/
│           ├── routes/
│           │   ├── (public)/
│           │   ├── (auth)/
│           │   ├── (student)/student/
│           │   ├── (employer)/employer/
│           │   ├── (auditor)/auditor/
│           │   ├── (adviser)/adviser/
│           │   └── (admin)/admin/
│           └── lib/
│               ├── server/
│               │   ├── action.ts
│               │   ├── actor.ts
│               │   └── runtime.server.ts
│               └── components/
├── packages/
│   ├── core/
│   │   └── src/
│   │       ├── shared/
│   │       │   ├── actor.ts
│   │       │   ├── database.ts
│   │       │   └── errors.ts
│   │       ├── modules/
│   │       │   ├── identity/
│   │       │   ├── academics/
│   │       │   ├── students/
│   │       │   ├── organizations/
│   │       │   ├── verification/
│   │       │   ├── internships/
│   │       │   ├── applications/
│   │       │   ├── placements/
│   │       │   ├── documents/
│   │       │   ├── notifications/
│   │       │   ├── audit/
│   │       │   └── reporting/
│   │       ├── layers.ts
│   │       └── index.ts
│   ├── db/
│   │   ├── prisma/
│   │   │   ├── schema/
│   │   │   │   ├── auth.prisma
│   │   │   │   ├── identity.prisma
│   │   │   │   ├── audit.prisma
│   │   │   │   └── ...
│   │   │   └── migrations/
│   │   └── src/
│   ├── auth/
│   └── config/
└── docs/
```

## Module map

| Module | Owns | Main roles |
| --- | --- | --- |
| `identity` | Accounts, roles, permissions, invitations, sessions | All |
| `academics` | Institutions, programs, program hours targets, practicum courses, terms, sections, section courses, enrollment, adviser assignments, adviser and auditor profiles | Admin, adviser |
| `students` | Student profile, section course, skills, eligibility | Student, adviser |
| `organizations` | Company profiles, employer membership, and supervisor details | Employer, auditor, admin |
| `verification` | Separate company and representative Review Requests, evidence, and decisions | Auditor, employer, admin |
| `internships` | Postings, requirements, slots, deadlines | Employer, student |
| `applications` | Applications, interviews, offers | Student, employer |
| `placements` | Placement clearance, private journals, signed WARs, recorded hours, and Narrative Report decisions | Student, adviser |
| `documents` | Upload checks, private file access, and retention | Scoped by record |
| `notifications` | Templates, email, preferences | All |
| `audit` | Append-only trail and denied actions | Admin, auditor |
| `reporting` | Read models and dashboards | Admin, adviser, auditor |

The employer is a user. The company is the organization and the tenant boundary. The auditor works for the institution, not for the company.

## Slice anatomy

Each business slice uses this shape.

```text
packages/core/src/modules/<module>/
├── domain/
│   ├── <entity>.ts
│   ├── <entity>-policy.ts
│   └── errors.ts
├── application/
│   ├── <use-case>.ts
│   └── ports/
│       └── <module>-repository.ts
├── persistence/
│   ├── prisma-<module>-repository.ts
│   └── <module>-queries.ts
├── <module>.contract.ts
├── <module>.layer.ts
├── <module>.public.ts
└── README.md
```

The identity slice is the reference. Read `packages/core/src/modules/identity/README.md` before you add a module.

The module has one aggregate root per slice. Interviews and offers are parts of the application aggregate. The placement is a separate aggregate in the placements module.

## Layer rules

1. `domain/` imports Effect and shared domain types only.
2. `domain/` never imports Prisma, SvelteKit, or another module.
3. `application/` imports `domain/` and its ports.
4. `application/` owns the transaction boundary and no SQL.
5. `persistence/` imports ports, the database client, and generated Prisma types.
6. `persistence/` is the only layer that knows tables.
7. Presentation imports `*.public.ts`, contract schemas, and DTOs.
8. A module imports another module only through `*.public.ts` or a bridge.
9. A cross-module write calls the owning module command.
10. A state change writes its audit row in the same transaction.

Enforce rules 1 to 8 with `dependency-cruiser`. Use package exports to hide internals.

```json
{
  "exports": {
    ".": "./src/index.ts",
    "./identity": "./src/modules/identity/identity.public.ts",
    "./layers": "./src/layers.ts"
  }
}
```

`@catalyst-v2/auth` and `@catalyst-v2/db` publish source files through explicit exports. Add a new export to the package manifest before any new subpath import. The current entries are:

| Package | Subpath | Target |
| --- | --- | --- |
| `@catalyst-v2/auth` | `.` | `src/index.ts` |
| `@catalyst-v2/auth` | `./password-policy` | `src/password-policy.ts` |
| `@catalyst-v2/db` | `.` | `src/index.ts` |
| `@catalyst-v2/db` | `./config` | `src/config.ts` |
| `@catalyst-v2/db` | `./generated` | `prisma/generated/client.ts` |
| `@catalyst-v2/db` | `./rate-limit` | `src/rate-limit.ts` |

Treat each manifest as the source of truth. Check it before you add a subpath import.

`<module>.public.ts` is a reviewed facade. It is not a barrel that re-exports every file.

## Presentation layer

SvelteKit owns the presentation layer.

- A `+page.server.ts` `load` function returns a serializable DTO.
- A form action parses the form, checks the role, calls one use case, and maps the result.
- An action holds no business rule.
- A `load` function does not call Prisma.
- A route group enforces the role for its pages. The groups are `(student)/student`, `(employer)/employer`, `(auditor)/auditor`, `(adviser)/adviser`, and `(admin)/admin`.
- The root `+layout.server.ts` resolves the session and actor. Each role group calls `guardRole`.
- `/dashboard` redirects each verified actor to the role home.
- The server checks the role again in each action.
- The UI hides controls, but the UI is not a security boundary.

Use `apps/web/src/lib/server/action.ts` for the Effect bridge. Use `apps/web/src/lib/server/actor.ts` for session and role checks.

## Business layer

The business layer splits into `domain/` and `application/`.

- `domain/` holds entities, value objects, policies, and state transitions.
- `application/` holds one use case per file.
- A use case takes a command object and returns a result.
- A use case reads and writes through ports.
- A port is an interface with an Effect service.
- A use case returns a tagged `AppError` for an expected failure.
- A use case does not throw.
- A use case does not import SvelteKit.

Keep a use case under 80 lines. Keep a repository method under 40 lines.

## Persistence layer

The persistence layer holds adapters and read models.

- A repository adapter implements one port.
- A query module returns screen-ready DTOs.
- A mapper converts between database rows and domain types.
- Persistence maps database failures to `AppError`.
- One top-level command runs in one transaction.
- A nested module command joins that transaction.
- Secondary effects go through the outbox.

Do not return Prisma types from a repository. Do not put business rules in a query.

## Database layer

`packages/db` owns the Prisma client and the schema.

- Better Auth generates `auth.prisma`. The `auth:generate` script runs `scripts/patch-auth-schema.ts` to restore the custom fields.
- Each business module owns one schema file.
- `prisma.config.ts` points to the schema folder.
- The migrations folder holds the schema history. Each schema change adds one migration. An existing database applies the pending migrations.
- Use `bun run db:migrate:prod` for production changes. It runs `prisma migrate deploy`.
- Store time in UTC. Show time in the institution time zone.
- Store hours as integer minutes.
- Store money in minor units.
- Use time-ordered IDs.

The schema files are `auth.prisma`, `identity.prisma`, `academics.prisma`, `students.prisma`, `organizations.prisma`, `verification.prisma`, `internships.prisma`, `applications.prisma`, `placements.prisma`, `documents.prisma`, `notifications.prisma`, `privacy.prisma`, `audit.prisma`, `outbox.prisma`, and `rate-limit.prisma`.

### Invariants

- One user holds one active role.
- One term is active at a time.
- A section course holds one adviser.
- A placement keeps the adviser of record. A later section course adviser change does not move it.
- A suspended company cannot publish a posting or receive an application.
- One WAR record belongs to one placement and reporting week. Keep the signed revision history. A replacement must not add the same week's hours again.
- A correction to company or representative evidence stays in the same Review Request. Only the assigned auditor decides.
- One active application per `(posting_id, student_id)`.
- Application status changes follow the transition table.
- One open offer per application.
- A company and its representative both need Company Auditor approval before they recruit in Catalyst.
- `filled_slots` never exceeds `slots`.
- Only the OJT Adviser clears the student to start, after the initial folder check.
- Only the student can read their journal or WAR draft. The adviser records hours from the signed WAR.
- Keep PEF downloads and final report acceptance closed when the program target is unknown or the recorded hours fall short.
- Only the adviser’s acceptance of the finished Narrative Report completes OJT.
- Check file type, size, and access before a file can be downloaded. The first release does not scan for malware.
- `audit_event` accepts inserts only.

Prisma does not declare partial unique indexes and check constraints. Add them in SQL migrations.

### Indexes

These examples describe the schema. Older tables and indexes do not set first-release behavior.

- `application(posting_id, status)`
- `application(student_id, status)`
- `internship_posting(status, application_deadline)`
- `time_entry(placement_id, status, entry_date)`
- `verification_case(status, assigned_auditor_id)`
- `notification(user_id, created_at)`
- `user_role_assignment(user_id) WHERE revoked_at IS NULL`
- `term((1)) WHERE state = 'active'`
- `weekly_report(placement_id, week_start, revision)`
- A GIN index on the posting search vector

## Roles

Read [Role matrix](design/shared/permissions-matrix.md) for the full table.

- Use one role per account. A second role needs a second account.
- Resolve `studentId` from `userId`. Never read it from a form.
- Check the permission matrix in the use case and the query. The admin edits the matrix.
- Use password sign-in for each admin and auditor session in the first release. MFA comes later.
- Use two named admin accounts. Do not use a shared role account. Use the one-time CLI bootstrap to create them.
- Check active company membership for each employer query.
- Let authorized auditors read unclaimed recruitment evidence. Log the read. Only the assigned auditor can decide.
- Check the adviser of record for placement decisions. Check the assigned program for hours target changes.
- Give Admin school setup and access scope, plus aggregate OJT reports. Do not give Admin routine student OJT file access or adviser decisions.
- Record a reason for each Admin exception.
- Check the role in the use case and in the repository query.

## Core flows

### Apply to a posting

1. The action parses the form and checks the student role.
2. The eligibility port checks year level, enrollment, and active placement.
3. The posting port checks status, deadline, slots, and recruitment approval.
4. The student submits a resume and adviser-signed endorsement letter. Record consent before sharing the files.
5. The repository writes the application and audit record. The outbox emits `ApplicationSubmitted` for the employer notice.

### Accept an offer

1. The student accepts an open offer.
2. Applications checks offer ownership and expiry.
3. Applications withdraws the other open applications. Acceptance does not start OJT.
4. The company gives the student the signed acceptance form. The student continues to the initial folder check.

### Clear a placement

1. The student brings the initial folder for a Catalyst offer or a company they found outside Catalyst.
2. The adviser checks the signed and sealed papers. The adviser clears the student or returns the full set with a reason.
3. The student starts only after clearance. An outside company does not need a Catalyst account.

### Complete OJT

1. The student submits supervisor-signed WARs. The adviser records the signed hours or returns a report with a reason.
2. The student can download the PEF at the program’s confirmed hours target. The adviser signs, then the supervisor evaluates and signs the same form.
3. The student uploads the finished Narrative Report. The adviser checks the report and the current hours target.
4. Adviser acceptance completes OJT. The official grade stays outside Catalyst.

## Enterprise controls

- Write one evlog wide event per action.
- Include `requestId`, `module`, `useCase`, `actorId`, `role`, `outcome`, and `durationMs`.
- Never log names, emails, or document contents.
- Log request and response metadata for every route. Log a payload only on `/api/*`, redacted and clipped at 4 KB. Keep credential routes out. See `apps/web/src/lib/server/evlog-capture.server.ts`.
- Check record access before giving a file download. Use short-lived links for private files. Do not display uploads inline.
- Check the allowed file types and size limits. Follow the [file decision](design/shared/design-decisions.md#sys-dd-004-file-check-without-a-scan).
- Rate-limit `/api/*` at the HTTP boundary. Use 100 requests per minute for general routes, 6 for AI, and 10 for auth. Key by user, then client IP.
- Audit each account change, each permission change, and each override.
- Audit each term state change, section course adviser change, company suspension, weekly report supersession, and verification reopen.
- Record consent before you share student data with an employer.
- Follow the Data Privacy Act when the school operates in the Philippines.
- Use keyset pagination for large lists.
- Use read models for dashboards.
- Use Postgres full-text search for postings.

## Testing and CI

- Test domain transitions with table-driven tests.
- Test use cases with in-memory ports.
- Test repositories against Postgres.
- Run one end-to-end journey per role.
- Run typecheck, lint, architecture rules, migrations, and tests on each pull request.
- Block a merge when a check fails.

## Delivery order

1. Foundation: actor, runtime, `AppLayer`, error mapping, audit, outbox, route guards, and the admin bootstrap.
2. Identity, academics, students.
3. Organizations, documents, verification.
4. Internships, applications.
5. Placements.
6. Notifications, reporting, worker.
7. Hardening: rate limits, retention, privacy review, load tests.

Ship one role journey per phase. Run the role end-to-end tests at each phase.

## Traps

- Global `services/`, `repositories/`, and `models/` folders.
- Prisma types in domain code or Svelte components.
- Business rules in actions or `load`.
- Role checks only in the UI.
- Cross-module repository imports.
- A generic `BaseRepository`.
- One module per role. Roles are authorization. Modules follow capabilities.
- Event-driven everything. Use events for side effects and commands for invariants.
- Files in Postgres.
- Personal data in logs.
- Offset pagination for large lists.
- Auditors who review every posting. Verify the company once unless the institution needs more.
- A role change on an existing account. Deactivate the account and create a new one.
- An adviser on the section. The section course holds the adviser.
- MFA in the first release. Use password sign-in and add MFA later.

## Current scaffold

- `packages/core` holds the shared actor, error type, database service, and identity slice.
- `packages/db` holds the domain schema files.
- `apps/web` holds the runtime bridge, actor helpers, action result mapping, the root actor load, the role guard, the shared role shell, and the role dashboards.
- The schema includes records from earlier OJT designs. Their presence does not make them first-release features.
- The role dashboards include placeholders. Check the route and use case before you treat a feature as available.

Run these commands after a schema change.

```bash
bun run db:generate
bun run db:migrate
```

Use `bun run db:migrate` to create and apply a migration. Use `bun run db:migrate:prod` to apply migrations to production.
