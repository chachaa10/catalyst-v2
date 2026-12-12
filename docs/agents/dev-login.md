# Local sign-in

Local accounts come from the [seed entry point](../../packages/db/prisma/seed.ts) and the [scenario seed](../../packages/db/prisma/seed-parts/seed-scenario.ts). Do not use these accounts on a deployed app.

The scenario seed and the development admin use the local seed password `SeedPass1234!`. The value lives in `SEED_PASSWORD` in both files. Read the value there if it changes. Do not look for these accounts in environment files.

## Seed accounts

- Admin: `catalyst.jobportal@gmail.com`. The seed creates a credential only in development. Production gets a credential only when the operator supplies `SEED_ADMIN_PASSWORD_HASH`. See `seedGovernance` in [seed-governance.ts](../../packages/db/prisma/seed-parts/seed-governance.ts).
- Scenario adviser: `adviser.scenario@catalyst.seed`.
- Scenario employer: `employer.scenario@catalyst.seed`.
- Scenario students: `student.scenario@catalyst.seed` and `student2.scenario@catalyst.seed`.

The system adviser (`adviser@catalyst.seed`) has no credential. Do not try to sign in with that account.

## Browser check

No sign-in page exists on this branch. The login routes were removed, and only the `/design-system` route holds files. Do not use old login selectors or a saved browser profile from the removed UI.

Use the [local setup](../../README.md#getting-started) to start and seed the app. Read the active port from the dev server output or `.pi/logs/dev.log`. `bun run dev` starts the full stack and writes that log. Use `bun run dev:web:logged` for a web-only server with logs at `.pi/logs/dev-web.log`.

```sh
SESSION="$(agent-browser session id --scope worktree --prefix catalyst-dev)"
agent-browser --session "$SESSION" open "$LOCAL_URL/<requested-path>"
```

Set `LOCAL_URL` to the dev server URL without a trailing slash. Run one browser command at a time per checkout.
