---
status: completed
updated: 2027-01-02
updated_at: 2027-01-02T00:00:00+08:00
---

# Rate limit thresholds

## Status

- [x] Add failing tests for route classification, auth policy and database concurrency helpers.
- [x] Implement database rules, read/clear helpers and concurrency leases.
- [x] Apply auth thresholds and per-account sign-in failure throttling.
- [x] Apply upload, export, message and bulk email thresholds in the app hook.
- [x] Apply recipient resend cooldown and user hourly resend limit.
- [x] Align seed settings, docs and tests.
- [x] Run unit, integration and architecture checks.

## Decisions

- Runtime constants in `packages/db/src/rate-limit.ts` are the source of truth for request limits.
- Remove unused auth limit keys from the seed and document the effective values.
- Keep the general API limit at 100 per minute and the AI limit at 6 per minute.
- Keep the global daily email cap at 120.
- Use the existing `rate_limits` table for concurrency leases with separate keys.

## Evidence

- Unit suite: 106 files and 1009 tests passed.
- Integration: 4 rate limit threshold tests, 2 auth rate limit tests and notice reads passed. Password reset, MFA and assisted recovery also passed.
- Architecture test passed.
- `check:fast` did not run because `effect-tsgo` 0.78.0 rejects the installed tsrs 7.1.0 version. Changed files were formatted with `vp fmt`.
- `typecheck` passes all package checks. The web check reports two existing type errors in the unmodified `notifications-notice-reads.integration.test.ts` file.
