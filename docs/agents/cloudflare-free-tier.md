# Cloudflare Free plan runbook

This runbook covers Cloudflare Workers and R2 usage for Catalyst. It records the repository settings, the verified account state from the latest deployment check, and the checks to run in the Cloudflare dashboard. Recheck the live settings after account or deployment changes.

The [Wrangler config](../../apps/web/wrangler.jsonc) names the Worker `portal`. When `workers.dev` is enabled for the account, the Worker host is `portal.catalyst-internship.workers.dev`.

## Free plan limits and failure behavior

| Resource | Free allowance | Behavior at the limit |
| --- | --- | --- |
| Worker upload size | 64 MiB uncompressed | Cloudflare rejects a larger deployment. The size guard warns above 50 MiB and fails above 60 MiB. |
| Static asset files | 20,000 files per Worker and 25 MiB per file | Cloudflare rejects a larger upload. Static assets served before the Worker are free and do not count as Worker requests. |
| Worker requests | 100,000 requests per day across Workers on the account | On Free, requests fail with error 1027 until the daily count resets at 00:00 UTC. |
| CPU time | 10 ms per invocation | An invocation that exceeds the limit fails with error 1102. |
| Memory | 128 MB per invocation | An invocation that exceeds the limit fails with error 1102. |
| Environment variables | 64 per Worker | The deployment rejects config above the limit. |
| Workers Logs | 0.5 GB ingestion per day and 7-day retention | On Free, log ingestion stops at the daily cap and resumes after the reset. |
| R2 Standard storage | 10 GB-month per month | Usage above the allowance is billed monthly. R2 does not hard-stop at the allowance. |
| R2 Class A operations | 1 million per month | Usage above the allowance is billed monthly. |
| R2 Class B operations | 10 million per month | Usage above the allowance is billed monthly. |
| R2 egress | Free | No charge. |

What is billed and what is hard-stopped:

- Workers Free request, CPU, memory, upload size, and static asset limits are hard stops. They do not create Workers overage charges on the Free plan.
- Workers Logs ingestion stops at the daily Free allowance. It resumes on the next day.
- R2 usage above the monthly Free allowance is billed. Treat R2 as pay-per-use after the allowance.
- The R2 Free allowance covers Standard storage only. Infrequent Access has no Free allowance and adds retrieval fees. Do not change the bucket storage class without a pricing review.
- A Workers spending limit is available only for paid or pay-as-you-go Workers usage. It can reject new Worker invocations at the threshold. It excludes R2 and other products. Confirm the account plan before you rely on it.
- Budget alerts notify the account owner. They do not stop traffic or billing.

## Current repository bindings and request behavior

- [wrangler.jsonc](../../apps/web/wrangler.jsonc) defines Worker `portal` with compatibility date `2026-12-23` and flag `nodejs_compat`.
- The R2 binding `FILES` points to bucket `catalyst-v2-files`.
- `observability.enabled` is `true` and `observability.head_sampling_rate` is `0.25`. The repository asks Workers Logs to capture about 25 percent of invocations. Recheck the deployed value after each deployment.
- The SvelteKit Cloudflare adapter writes the built Worker config and adds the static assets binding `ASSETS`. The size guard rejects `assets.run_worker_first` and requires the assets binding when assets are present.
- Static files from the built client directory serve before the Worker. These requests are free and do not consume the daily Worker request limit.
- Pages, remote functions, form actions, uploads, and downloads run through the Worker. They count toward daily requests and CPU time.
- Uploads call R2 `put`, which is a Class A operation. Downloads go through a short-lived HMAC-signed app route, and the Worker calls R2 `get`, which is a Class B operation. Deletes call R2 `delete`, which is a Class A operation. The bucket stays private.
- [stored-files.ts](../../packages/core/src/modules/documents/application/stored-files.ts) enforces an application storage cap of 8 GiB. When an upload would exceed the cap, the app tries to purge up to three expired unreferenced files and checks the used bytes again. If the upload still does not fit, the request fails with `storage_quota_exceeded` and the user sees the file storage full message. The 8 GiB cap leaves margin below the 10 GB-month R2 Standard allowance.
- The migration [20261220120000_file_retention_default](../../packages/db/prisma/migrations/20261220120000_file_retention_default/migration.sql) sets the database default for `files.retention_expires_at` to 365 days after creation. This default applies to new rows. Check older rows with a null expiry before you expect purge to remove them.
- [purgeExpiredFiles](../../packages/core/src/modules/documents/application/stored-files.ts) selects files whose retention expiry has passed and that no active relation references. It deletes the R2 object first and then deletes the metadata row. A failed object delete skips the row so a later purge can retry.
- The Admin daily jobs action runs purge with a limit of 10 files. Upload pressure runs purge with a limit of 3 files. [storage-cleanup.server.ts](../../apps/web/src/lib/server/storage-cleanup.server.ts) removes stored objects when a metadata write fails after upload.

## Verified account state on 2026-12-23

- The deployed Worker `portal` reported `observability.enabled: true`, `head_sampling_rate: 0.25` for overall observability and logs, and invocation logs enabled.
- Two budget alert policies are enabled. `Catalyst low-spend budget alert` has $1 and $5 thresholds. The auto-created default policy has $10, $20, $50, and $100 thresholds. Both notify the existing billing recipient.
- No Workers spend policy exists. The account subscription listing exposes R2 only, so confirm the Workers plan in the dashboard before adding a Workers spend policy.
- The R2 bucket `catalyst-v2-files` uses Standard storage.
- Current Cloudflare CLI auth can read notification and Observability settings. It cannot read billing usage totals. Use Billing and then Billable Usage for the current cycle totals.
- GitHub Actions deploys `main` with the account-owned API token `catalyst-v2 GitHub Actions deploy`. Its permissions are Account Settings Read, Workers Scripts Write, and Workers R2 Storage Write. Rotate or revoke it on the Cloudflare API Tokens page.

## Dashboard guardrails

Verify these controls in the Cloudflare dashboard. Record any changed values in an operations note or the account change record.

### Billing budget alert

- The low-spend and default budget alert policies are active with the thresholds listed in the verified account state above.
- Open Billing and then Billable Usage to review current-cycle R2 storage and operation spend.
- A budget alert only notifies. It does not stop requests or charges.
- Check Billable Usage weekly and before each production deploy.

### Workers spending limit

- Check the account plan first. A Workers spending limit applies to paid or pay-as-you-go Workers usage only.
- If the account uses paid Workers, review the Workers spending limit and record the confirmed threshold.
- The Workers spending limit excludes R2. It does not stop R2 storage or operation charges.
- Free plan accounts rely on the daily request hard stop instead.

### R2 metrics and storage class

- Open R2, select bucket `catalyst-v2-files`, and check Metrics for storage, Class A operations, Class B operations, requests, and egress.
- Check that the bucket uses Standard storage class. The Free allowance covers Standard storage only. Do not move objects or the bucket to Infrequent Access without a pricing review and account owner approval.
- Check Billing and then Billable Usage for R2 usage above the monthly allowance.
- Keep the bucket private. Use signed application routes for downloads instead of public bucket access.
- Review object storage against the 8 GiB application cap and the 10 GB-month R2 allowance. Investigate large differences between database file bytes and R2 metrics.

### Observability usage and sampling

- Open Workers and Pages, select Worker `portal`, and review Logs and Observability usage.
- Free Workers Logs allows 0.5 GB per day and keeps entries for 7 days.
- The Wrangler config sets `head_sampling_rate` to `0.25`. The setting samples whole invocations, not individual log lines. Expect roughly 25 percent of invocations to appear in Workers Logs.
- Missing invocations can be expected under sampling. Keep all log events from the sampled invocation so each captured request remains useful.
- If ingestion approaches the daily cap, lower `head_sampling_rate` or reduce log volume. For a short investigation, raise sampling temporarily and watch ingestion. Log ingestion stops at the cap until the next day.

### Error 1027 and 1102 watch

- Check Worker metrics and Workers Logs for error responses and invocation failures.
- Error 1027 means the Workers Free account reached its 100,000 daily request limit. Requests fail or skip the Worker until the daily reset at 00:00 UTC. Check the request spike source and review the traffic before waiting for the reset.
- Error 1102 means an invocation exceeded the CPU or memory limit. Find the expensive route in Workers Logs and compare its CPU time with the 10 ms Free limit.
- Record the incident time, route, and dashboard usage reading in the operations log.

### Auth scrypt CPU watch

Better Auth credential flows use scrypt for password hashing. Sign-in, registration, password reset, and password change can use more than 10 ms of CPU in one invocation.

1. Run one credential sign-in or password flow in a test session.
2. Open Workers and Pages, select Worker `portal`, and open Workers Logs.
3. Filter for the auth path, such as `/login`, `/sign-up/employer`, `/forgot-password`, or `/reset-password`.
4. Open the matching invocation and read its CPU time. Do not use wall time, because network waits do not count toward CPU time.
5. Compare the value with the 10 ms Free limit. Repeat when sampling hides the invocation.
6. If you see error 1102 or CPU time near the limit, confirm the capture with a higher temporary sampling rate. Review paid plan CPU limits with the account owner. Do not lower the scrypt cost without a security review.

### Storage cap, retention, and cleanup checks

- Check the R2 bucket metrics and the Admin daily jobs result after cleanup runs.
- The application cap is 8 GiB. At the cap, upload purge handles up to three expired unreferenced files before it rejects the upload.
- Default retention is 365 days for new file rows. Purge only removes expired files with no remaining references. Do not expect it to remove files that active records still reference.
- Confirm that failed metadata writes do not leave orphan objects. Check Workers Logs for cleanup warnings when storage failures occur.
- Do not add an R2 lifecycle rule that deletes objects still required by database records. The application purge deletes the object and metadata row as a pair.

## Commands

Pushes to `main` deploy production through GitHub Actions after all checks pass. Take a Neon snapshot before pushing a commit that includes a production migration because the workflow applies pending migrations without creating a snapshot.

Run the Worker size and config guard from the repository root:

```sh
bun run check:worker-size
bun run deploy:check
```

`check:worker-size` builds the app and then checks:

- Worker Total Upload with a warning above 50 MiB, a failure above 60 MiB, and the 64 MiB platform limit.
- Static asset count with a warning above 16,000 files and a failure above 20,000 files.
- Every static asset file against the 25 MiB per-file limit.
- Generated Worker config for missing assets, a missing assets binding, or enabled `assets.run_worker_first`.
- Generated Worker config for unexpected KV namespace, D1, Durable Objects, Queue, Hyperdrive, or cron trigger entries.

Check live Worker logs after Wrangler login from the web app directory:

```sh
cd apps/web
bunx wrangler login
bunx wrangler tail portal --format pretty
```

Inspect bucket metadata from the web app directory:

```sh
cd apps/web
bunx wrangler r2 bucket info catalyst-v2-files
```

Wrangler does not show all account usage totals. Read request count, CPU errors, log ingestion, R2 storage, and R2 operation usage from the Cloudflare dashboard pages named in [Dashboard guardrails](#dashboard-guardrails).
