# Vercel migration TODO

Status: completed

## Goal

- Deploy the SvelteKit app on Vercel Hobby.
- Use https://catalyst-internship-portal.vercel.app/ as the production URL.
- Keep Neon as the database.
- Keep Cloudflare R2 bucket `catalyst-v2-files` as file storage through the S3 API.
- Remove the Cloudflare Worker `portal` and keep the R2 bucket.
- Follow TDD for the storage migration.
- Keep only two env value files: `apps/web/.env.local` for local development and `apps/web/.env.production.local` for production.

## Planned

None.

## In progress

None.

## Blocked

None.

## Completed

- [x] Write failing tests for R2 S3 file storage adapter.
- [x] Add R2 S3 credentials and environment schema.
- [x] Replace Cloudflare Worker binding storage with R2 S3 storage.
- [x] Switch SvelteKit adapter from Cloudflare to Vercel with `sin1` region.
- [x] Restore Vercel config and deployment scripts.
- [x] Remove Cloudflare Worker config, bindings, scripts, size guard and CI job.
- [x] Update README, AGENTS, and deployment runbook for Vercel compute plus R2 storage.
- [x] Consolidate env value files to `apps/web/.env.local` and `apps/web/.env.production.local`.
- [x] Create and configure Vercel project `catalyst-internship-portal`.
- [x] Connect Vercel project to GitHub repository `chachaa10/catalyst-v2` with production branch `main`.
- [x] Set production environment values, including `_VARLOCK_ENV_KEY`, `BETTER_AUTH_URL`, and R2 credentials.
- [x] Run tests and checks: lint, formatting, typecheck, architecture, unit, and component tests.
- [x] Deploy production and verify routes: `/` 303, `/login` 200, `/forgot-password` 200, `/terms-and-conditions` 200, `/favicon.ico` 200.
- [x] Delete Cloudflare Worker `portal`.
- [x] Confirm R2 bucket `catalyst-v2-files` is still present.
