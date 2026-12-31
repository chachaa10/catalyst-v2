---
status: completed
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Phase 8.5 cross-role verification

30 December 2026 · [Issue 184](https://github.com/chachaa10/catalyst-v2/issues/184) · Synthetic records in isolated test databases. Compare the [role matrix](../specification/ROLE_PERMISSIONS.md) and [quality requirements](../requirements/Catalyst-Non-Functional-Requirements-v2.md).

## Automated access checks

| Role | Allowed | Denied |
| --- | --- | --- |
| Student | Read own internal or external record, CSV, private notice and uploaded file. | Another student cannot read the record or CSV, see the notice or fetch the file. |
| Company Representative | Read authorized internal summary columns and own company evidence. | External placements stay out of lists, counts, searches, reports and files after claim and replacement. Adviser routes remain restricted. |
| Company Auditor | Verify an external business and hold assigned reviews. | Deactivation revokes access and returns unfinished reviews. |
| OJT Adviser | Read and update assigned work in the covered program and term. | Revocation blocks reads and writes. Reassignment limits the new Adviser to the new scope. |
| Admin | See company, assigned Auditor and review status for continuity. | Cannot decide the review or access its evidence. |

[Session replay](../../apps/web/test/e2e/session-revocation.e2e.spec.ts) restores old cookies before each request on each path. Records, CSV, notices and file entry points redirect to login. The issued download URL returns 404. The surviving session still retrieves the original bytes. The file is a student supporting upload.

[Isolation](../../apps/web/test/integration/phase-6-isolation.integration.test.ts), [file grants](../../apps/web/test/integration/file-access.integration.test.ts), [Auditor continuity](../../apps/web/test/integration/auditor-continuity.integration.test.ts) and [offer capacity](../../apps/web/test/integration/applications-capacity.integration.test.ts) passed 12 integration tests. Concurrent deactivations preserve one active Auditor. Competing offers on one application leave one pending offer.

## Automated browser evidence

The [role checks](../../apps/web/test/e2e/auth-roles.e2e.spec.ts) use MFA and follow the root redirect. Each of the five accounts reached its own home. All 20 direct requests to other role homes returned 403 with no redirect. The [external host journey](../../apps/web/test/e2e/external-host.e2e.spec.ts) checks the Student to Auditor handoff. [Representative checks](../../apps/web/test/e2e/phase-6-adviser-work-records.e2e.spec.ts) verify the internal summary and reject Adviser routes.

- At a 320 × 720 CSS pixel viewport, each home fit the document width. This checks horizontal overflow only.
- On login, Tab moved from Email to Forgot password? to Password. Shift+Tab reversed the order. The test checks focus and viewport position. The first assertion incorrectly skipped the recovery link. The corrected test passed.
- Axe found no violations of color contrast, input label, button name or link name rules on the mobile login page. This covers machine-testable elements only.
- At 200% CSS zoom in a 640 × 900 viewport, login retained both fields and stayed within the viewport.

A two-worker run exposed duplicate policy acceptance writes when two suites seeded the same accounts. The external host scenario now creates separate Student and Auditor accounts. All 16 browser scenarios passed with two workers and no retries.

## Reproduction

Run from the prepared worktree with PostgreSQL available. Use the guarded test databases.

```sh
bunx vp test --project integration phase-6-isolation.integration.test.ts applications-capacity.integration.test.ts auditor-continuity.integration.test.ts file-access.integration.test.ts --testTimeout=30000
bun run test:e2e:local auth-roles.e2e.spec.ts session-revocation.e2e.spec.ts phase-6-adviser-work-records.e2e.spec.ts external-host.e2e.spec.ts --grep 'revoked student session|sign-in lands|forbidden from every other|login keeps|representative sees|representative cannot|Student proposes' --workers=2 --retries=0 --project=app --no-deps
```

## Manual evidence

No manual sign-off. Check native browser zoom at 200%, focus visibility through complete journeys, screen reader announcements and contrast that automation cannot determine. Test physical devices and other supported browsers before claiming browser coverage.
