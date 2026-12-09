# Local sign-in

Use the [seed fixtures](../../packages/db/prisma/seed/seed.fixture.ts) and [seed password](../../packages/db/prisma/seed/password.ts) for local accounts. Do not look for these accounts in environment files or use them on a deployed app.

The development seed creates 1,000 students, 50 companies, 20 advisers, and 2 auditors with linked workflow records. Student emails use `student<number>@example.com`, adviser emails use `adviser<number>@example.com`, employer emails use `employer<number>@example.com`, and auditor emails use `auditor<number>@example.com`. The admin email stays `catalyst.jobportal@gmail.com`.

Use the [local setup](../../README.md#getting-started) to start and seed the app. Read the active port from the dev server output or `.pi/logs/dev.log`. `bun run dev` starts the full stack and writes that log. Use `bun run dev:web:logged` for a web-only server with logs at `.pi/logs/dev-web.log`.

## Reuse a browser login

Set `LOCAL_URL` to the dev server URL without a trailing slash. From the repo root, create or reuse a worktree-scoped session and pass its name on each command. If commands run in separate shells, repeat the `SESSION` assignment before each one. Run one browser command at a time per checkout.

```sh
SESSION="$(agent-browser session id --scope worktree --prefix catalyst-dev)"
bun -e 'import { DEFAULT_PASSWORD } from "./packages/db/prisma/seed/password.ts"; process.stdout.write(DEFAULT_PASSWORD)' |
  agent-browser --session "$SESSION" auth save catalyst-admin \
    --url "$LOCAL_URL/login" \
    --username catalyst.jobportal@gmail.com \
    --username-selector "#sign-in-identifier" \
    --password-selector "#sign-in-password" \
    --password-stdin
agent-browser --session "$SESSION" auth login catalyst-admin
agent-browser --session "$SESSION" open "$LOCAL_URL/<requested-path>"
```

The [seed password](../../packages/db/prisma/seed/password.ts) goes through stdin and stays out of process arguments. Save the profile once. Later checks can start at `auth login` and open the requested local path directly.
