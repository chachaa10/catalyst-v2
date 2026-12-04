# Design decisions

This file keeps cross-module rationale. For live behavior, follow the source links in the [documentation index](../../README.md).

- **SYS-DD-002, managed hosting.** Use managed web, database, and file services because the school has no server operator. Keep services close to the school in Singapore where available. Use a transactional outbox at the expected volume rather than operating a separate queue. The [deployment config](../../../vercel.json) defines the web region.
- **SYS-DD-003, email.** Use a school-owned sender. The app should record delivery failures without losing the underlying decision. Verify credentials, provider quotas, and deliverability at pilot scale.
- **SYS-DD-004, upload scope.** The school did not choose a malware scanner for the first release. Byte and type checks are not malware scanning. Keep evidence private and serve it as a download after a record-level check. Retention and cleanup of abandoned or rejected uploads still need an owner and policy.
- **SYS-DD-005, historical records.** Snapshot names and other facts when needed to explain an old decision after live data changes. Preserve records and their audit history instead of deleting them from the operational record.
- **SYS-DD-006, student identity.** Keep one active student record for a student ID so historical enrollments do not create a second live identity. Use the [migrations](../../../packages/db/prisma/migrations) for constraints that Prisma cannot express.
- **SYS-DD-019 and SYS-DD-020, discovery.** Keep [matching](matching.md) separate from placement allocation.
- **SYS-DD-025 through SYS-DD-028, LCC baseline.** The [school workflow](../../shared/lcc-ojt-workflow.md) replaces earlier accreditation, conditional offers, daily time approval, and separate evaluation designs. Preserve private folder drafts and keep the [feedback rules](../../ui-system.md#feedback-and-accessibility) separate from workflow decisions.
- **Retired transports.** The deployment owner confirmed on 2026-12-02 that no deployed client, job, script, or monitor used the retired oRPC routes or Neon Auth verification endpoint. Local boundary checks and a short window of request logs supported that sign-off. They do not replace owner confirmation. Both are now removed from the app.
