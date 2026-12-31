---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Cloudflare Free plan runbook

This runbook covers Cloudflare Workers and R2 usage for Catalyst. Recheck the live settings after account or deployment changes. The [Wrangler config](../../apps/web/wrangler.jsonc) names the Worker `portal`. When `workers.dev` is enabled, the host is `portal.catalyst-internship.workers.dev`.

## Free plan limits

| Resource | Free allowance | Behavior at the limit |
| --- | --- | --- |
| Worker upload size | 64 MiB uncompressed | Cloudflare rejects a larger deployment. The size guard warns above 50 MiB and fails above 60 MiB. |
| Static asset files | 20,000 files per Worker and 25 MiB per file | Cloudflare rejects a larger upload. Static assets served before the Worker are free and do not count as Worker requests. |
| Worker requests | 100,000 requests per day across Workers on the account | Requests fail with error 1027 until the daily count resets at 00:00 UTC. |
| CPU time | 10 ms per invocation | An invocation that exceeds the limit fails with error 1102. |
| Memory | 128 MB per invocation | An invocation that exceeds the limit fails with error 1102. |
| Environment variables | 64 per Worker | The deployment rejects config above the limit. |
| Workers Logs | 0.5 GB ingestion per day and 7-day retention | Ingestion stops at the daily cap and resumes after the reset. |
| R2 Standard storage | 10 GB-month per month | Usage above the allowance is billed monthly. R2 does not hard-stop. |
| R2 Class A operations | 1 million per month | Usage above the allowance is billed monthly. |
| R2 Class B operations | 10 million per month | Usage above the allowance is billed monthly. |
| R2 egress | Free | No charge. |

Workers Free request, CPU, memory, upload size and static asset limits are hard stops. R2 usage above the monthly allowance is billed. The R2 Free allowance covers Standard storage only. Infrequent Access adds retrieval fees. A Workers spending limit applies only to paid Workers usage and excludes R2. Budget alerts notify the account owner and do not stop traffic or billing.

## Repository bindings and behavior

- The Worker uses compatibility date `2026-12-23` and flag `nodejs_compat`. The R2 binding `FILES` points to bucket `catalyst-v2-files`.
- `observability.enabled` is `true` and `observability.head_sampling_rate` is `0.25`. The setting samples whole invocations, not log lines. Recheck the deployed value after each deployment.
- The SvelteKit Cloudflare adapter writes the built Worker config and adds the static assets binding `ASSETS`. The size guard rejects `assets.run_worker_first` and requires the assets binding when assets are present.
- Static files from the built client directory serve before the Worker and do not consume Worker requests. Pages, remote functions, form actions, uploads and downloads run through the Worker.
- Uploads call R2 `put` and deletes call `delete` (Class A). Downloads use a short-lived HMAC-signed app route and call `get` (Class B). The bucket stays private.
- [stored-files.ts](../../packages/core/src/modules/documents/application/stored-files.ts) enforces an 8 GiB application storage cap. When an upload would exceed the cap, the app tries to purge up to three expired unreferenced files, then rejects the upload with `storage_quota_exceeded` if it still does not fit. The cap leaves margin below the 10 GB-month R2 allowance.
- The [Prisma 8 contract](../../packages/db/prisma/contract.prisma) sets `files.retention_expires_at` to 365 days after creation for new rows. Check older rows with a null expiry before expecting purge to remove them.
- `purgeExpiredFiles` deletes the R2 object first, then the metadata row. A failed object delete skips the row for a later retry. The Admin daily jobs action purges up to 10 files. Upload pressure purges up to 3. [storage-cleanup.server.ts](../../apps/web/src/lib/server/storage-cleanup.server.ts) removes stored objects when a metadata write fails after upload.

## Account state on 2026-12-23

Recheck these values after account changes.

- Worker `portal` reported observability enabled at `head_sampling_rate: 0.25` with invocation logs enabled.
- Two budget alert policies are active. `Catalyst low-spend budget alert` uses $1 and $5 thresholds. The default policy uses $10, $20, $50 and $100 thresholds. Both notify the billing recipient.
- No Workers spend policy exists. The account exposes R2 only, so confirm the Workers plan before adding a spend policy.
- Bucket `catalyst-v2-files` uses Standard storage.
- The Cloudflare CLI can read notification and Observability settings but cannot read billing usage totals. Use Billing and Billable Usage for current-cycle totals.
- GitHub Actions deploys `main` with the account-owned API token `catalyst-v2 GitHub Actions deploy`. Its permissions are Account Settings Read, Workers Scripts Write and Workers R2 Storage Write. Rotate or revoke it on the Cloudflare API Tokens page.

## Dashboard checks

Review these controls after account changes.

- **Billing alerts and usage:** confirm both budget alert policies are active. Check Billable Usage weekly and before each production deploy. Budget alerts do not stop charges.
- **Workers spending limit:** check the account plan. Record the confirmed threshold for paid Workers. The limit excludes R2. Free accounts rely on the daily request hard stop.
- **R2 metrics and storage class:** open bucket `catalyst-v2-files` and check storage, Class A, Class B, requests and egress. Confirm Standard storage. Do not move to Infrequent Access without a pricing review and owner approval. Keep the bucket private. Compare R2 storage with the 8 GiB application cap and investigate large differences from database file bytes.
- **Observability:** confirm the sampling rate and watch Workers Logs ingestion against 0.5 GB per day. Lower `head_sampling_rate` or log volume when ingestion approaches the cap. Raise sampling briefly for an investigation.

## Error and CPU watch

- Error 1027 means the account reached 100,000 daily requests. Requests fail or skip the Worker until 00:00 UTC. Find the request spike before waiting for the reset.
- Error 1102 means an invocation exceeded CPU or memory. Find the expensive route in Workers Logs and compare CPU time with the 10 ms Free limit. Do not use wall time.
- Better Auth credential flows use scrypt. Sign-in, registration, password reset and password change can exceed 10 ms CPU. Run one flow, filter Workers Logs for the auth path (`/login`, `/sign-up/employer`, `/forgot-password`, `/reset-password`), open the invocation and read its CPU time. Repeat when sampling hides it. For CPU near the limit or error 1102, capture with higher temporary sampling. Review paid plan limits with the owner. Do not lower scrypt cost without a security review.
- Record the incident time, route and dashboard usage reading in the operations log.

## Storage cleanup checks

- Check R2 metrics and the Admin daily jobs result after cleanup runs.
- At the 8 GiB cap, upload purge handles up to three expired unreferenced files before rejecting the upload.
- Purge removes only expired files with no remaining references. Retained rows keep their files.
- Confirm failed metadata writes leave no orphan objects. Check Workers Logs for cleanup warnings.
- Do not add an R2 lifecycle rule that deletes objects still required by database records. The application purge deletes the object and metadata row together.

## Commands

Pushes to `main` deploy production through GitHub Actions after all checks pass. Take a Neon snapshot before pushing a commit that includes a migration because the workflow applies pending migrations without creating a snapshot.

```sh
bun run check:worker-size
bun run deploy:check
```

`check:worker-size` builds the app and checks:

- Worker upload size: warning above 50 MiB, failure above 60 MiB, platform limit 64 MiB.
- Static asset count: warning above 16,000 files, failure above 20,000 files.
- Every static asset file against the 25 MiB per-file limit.
- Generated Worker config for missing assets, a missing assets binding or enabled `assets.run_worker_first`.
- Generated Worker config for unexpected KV namespaces, D1 databases, Durable Objects, Queues, Hyperdrive or cron triggers.

Check live logs and bucket metadata from the web app directory:

```sh
cd apps/web
bunx wrangler login
bunx wrangler tail portal --format pretty
bunx wrangler r2 bucket info catalyst-v2-files
```

Wrangler does not show all account usage totals. Read request count, CPU errors, log ingestion, R2 storage and R2 operation usage from Billing and the dashboard pages named above.

## Phase 7 private documents

Set these values in the server environment. Limits use units of 1,048,576 bytes.

| Setting | Default | Scope |
| --- | ---: | --- |
| `PEF_MAX_MB` | 10 | One evaluated PEF scan |
| `NARRATIVE_MAX_MB` | 25 | One Narrative PDF |
| `STUDENT_UPLOAD_QUOTA_MB` | 200 | All files attributed to the uploader when adding either PDF |
| `NARRATIVE_ARCHIVE_MAX_MB` | 25 | Combined source bytes for one ZIP, clamped to 1–40 MB and at most 100 files |

The synthetic deployment defaults to `SYNTHETIC_FILE_VALIDATION=true`. It checks PDF format and size only. A clean status in this mode does not certify a malware scan. Set the flag to false to block these uploads until a scanning provider is integrated and tested. Do this before any real student data is used.

The migration links earlier PEF events to matching file metadata when available. Reconcile any older scans with missing metadata against private storage before relying on storage totals. Preserve the original objects and use verified byte counts.
