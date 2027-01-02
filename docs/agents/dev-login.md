---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Local sign-in

Local accounts come from the [seed entry point](../../packages/db/prisma/seed.ts) and the [scenario seed](../../packages/db/prisma/seed-parts/seed-scenario.ts). Do not use these accounts on a deployed app.

Every seed command prompts for the seed Admin email and password. The scenario accounts use the same password. The password prompt is hidden in an interactive terminal. Never commit seed credentials.

## Seed accounts

- Admin: the email and password entered when running the seed. The default email is `catalyst.jobportal@gmail.com`. The seed creates a credential only in development. See [deployment and handover](../plans/legacy-identity-inventory.md) for production. See `seedGovernance` in [seed-governance.ts](../../packages/db/prisma/seed-parts/seed-governance.ts).
- Adviser: `adviser1@example.com`.
- Auditor: `auditor1@example.com`.
- Company representatives: `employer1@example.com` to `employer5@example.com`. `employer1@example.com` is the primary demo representative at Primera Digital Solutions Inc.
- Students: `student1@example.com` to `student6@example.com`. `student1@example.com` is the active data analyst intern, `student2@example.com` has a pending offer and interview, `student3@example.com` is on an active health information placement, and `student4@example.com` is on a placement awaiting completion review.

The system adviser (`adviser@catalyst.seed`) has no credential. Do not try to sign in with that account.

In development, `/login` shows a Development quick sign-in panel. Pick a role and a seeded account, then press Sign in as selected account. The panel is hidden outside development. The server creates the development session directly without the seed password.

### Agent quick login

In development, agents can sign in with one GET request at `/login/agent`. The endpoint creates a seeded account session directly and redirects to the role home or an optional safe `next` path. It is disabled unless the Vite dev server is running with `APP_ENV=development`.

- `/login/agent?role=admin`
- `/login/agent?role=adviser&next=/adviser`
- `/login/agent?role=auditor&next=/auditor`
- `/login/agent?role=company-representative&next=/company-representative`
- `/login/agent?role=student&next=/student/postings`

Use `account` to choose a specific seeded account. It accepts the seed slug, email, email local part, or `admin`. The optional `next` value must be a local path and cannot start with `/login` or `//`.

- `/login/agent?account=student2@example.com&next=/student`
- `/login/agent?account=employer1&next=/company-representative`
- `/login/agent?account=admin&next=/admin`

## Browser check

Sign in at `/login` with a seed account from the list above and the password entered during seeding. Company Representative registration currently lives at `/sign-up/company-representative`. Password recovery lives at `/forgot-password` and `/reset-password`.

Use the [local setup](../../README.md#getting-started) to start and seed the app. Read the active port from the dev server output or `apps/web/.evlog/logs/dev.log`. `bun run dev` starts the full stack and writes that log.

```sh
bunx playwright-cli open "$LOCAL_URL/<requested-path>"
```

Set `LOCAL_URL` to the dev server URL without a trailing slash. Run one browser command at a time per checkout.
