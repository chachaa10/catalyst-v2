# Local sign-in

Use the [seed fixtures](../../packages/db/prisma/seed/seed.fixture.ts) and [seed password](../../packages/db/prisma/seed/password.ts) for local accounts. Do not look for these accounts in environment files or use them on a deployed app.

The development seed creates 1,000 students, 50 companies, 20 advisers, and 2 auditors with linked workflow records. Student emails use `student<number>@example.com`, adviser emails use `adviser<number>@example.com`, employer emails use `employer<number>@example.com`, and auditor emails use `auditor<number>@example.com`. The admin email stays `catalyst.jobportal@gmail.com`.

Use the [local setup](../../README.md#getting-started) to start and seed the app. Read the active port from the dev server output.
