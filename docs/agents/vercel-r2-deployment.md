---
status: active
updated: 2027-01-01
---

# Vercel and Cloudflare R2 runbook

The app runs on Vercel Hobby with functions in Singapore (`sin1`). Production uses https://catalyst-internship-portal.vercel.app/. Neon provides PostgreSQL. Cloudflare R2 provides private file storage.

## Deployment

- Project: `catalyst-internship-portal` in the Vercel Hobby team.
- Root config: [vercel.json](../../vercel.json) with `regions: ["sin1"]`.
- Framework: SvelteKit with `@sveltejs/adapter-vercel` using `runtime: "nodejs24.x"`.
- Production environment values are managed in Vercel. Local copies stay in ignored `apps/web/.env.production.local`.
- `BETTER_AUTH_URL` is `https://catalyst-internship-portal.vercel.app`.
- Pushes to `main` deploy through the Vercel Git integration after CI passes.
- Run `bun run db:migrate:prod` separately before a deploy with schema changes. Take a Neon snapshot first per [ADR 0001](../adr/0001-incremental-schema-sync.md).

## Cloudflare R2 storage

The Worker `portal` was removed. Keep the R2 bucket `catalyst-v2-files` and its S3 API token.

- Bucket: `catalyst-v2-files` (private, APAC).
- Endpoint: `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`.
- Region: `auto`.
- Environment keys: `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
- The R2 S3 credentials are derived from a Cloudflare account API token scoped to the bucket with Object Read and Write. The S3 secret is the SHA-256 hex digest of the API token value.
- The app uses `@aws-sdk/client-s3` with path-style requests and `requestChecksumCalculation: "WHEN_REQUIRED"`.

### Storage behavior

- Uploads call R2 `PutObject` with `Cache-Control: private, no-store` and the declared content type.
- Deletes call R2 `DeleteObject`.
- Downloads use the existing short-lived HMAC-signed app route `/files/<token>`. The route streams the R2 object with private cache headers.
- Missing objects return `null` from `readStoredFile` so routes return 404.
- Other R2 failures map to transient `FileStorageError` values and use the existing retry wrapper.
- Production uses R2. Development and test use local filesystem storage under the OS temporary directory at `catalyst-v2-local-files`, so CI never needs R2 credentials for browser or integration tests.
- The storage runtime is created lazily so importing the web runtime does not require Varlock env initialization.
- [stored-files.ts](../../packages/core/src/modules/documents/application/stored-files.ts) enforces the 8 GiB application storage cap. The R2 free allowance is 10 GB-month, 1 million Class A operations and 10 million Class B operations per month with free egress.
- Do not add an R2 lifecycle rule that deletes objects still required by database records. The application purge deletes the object and metadata row together.

## Verification

Local storage tests run with the unit suite:

```sh
bun run test:unit -- --project unit apps/web/src/lib/server/r2-file-storage.test.ts
```

Production smoke checks:

```sh
curl -I https://catalyst-internship-portal.vercel.app/
curl -I https://catalyst-internship-portal.vercel.app/login
```

Cloudflare account checks:

```sh
bunx wrangler r2 bucket info catalyst-v2-files
```

## Environment values

- `_VARLOCK_ENV_KEY` (required by the Vercel build for Varlock)
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`
- `DATABASE_URL`, `DATABASE_URL_UNPOOLED`
- `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX`
- `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`
- `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`
- `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`
