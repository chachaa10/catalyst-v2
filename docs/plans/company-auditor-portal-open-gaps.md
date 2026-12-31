---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Company Auditor implementation gaps

## Release hold · 30 December 2026

The verification service operator should confirm the deployed reminder and release schedule. The school DPO must approve evidence retention and hosting before reviewers use real documents. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## School policy before production

Keep school decisions separate from software delivery: serious-rejection clearance, evidence alternatives, renewal exceptions, retention and official contacts.

## Verification references

See the [implementation checklist](../../IMPLEMENTATION_CHECKLIST.md), [queue integration tests](../../apps/web/test/integration/verification-queue.integration.test.ts) and [file access tests](../../apps/web/test/integration/file-access.integration.test.ts) for current coverage. See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md) for intended behavior.
