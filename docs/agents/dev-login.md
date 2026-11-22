# Dev sign in

The seed creates one admin account. Use it to sign in to the local app.

| Field | Value |
| --- | --- |
| Email | `catalyst.jobportal@gmail.com` |
| Password | `Qwert1234` |

## Start the app

Run `bun run dev`. Read the URL from the output. The port changes when another
dev server holds 5173.

## Source of the values

The email sits in `packages/db/prisma/seed/fixtures.ts`. The password sits in
`packages/db/prisma/seed/password.ts`. Change the values there, not in this
file.

## Rules

- Use this account for local checks only.
- Do not open `apps/web/.env.local` to find the account. The file holds the
  database secret.
- Run `bun run db:seed` to load the seed data again.
