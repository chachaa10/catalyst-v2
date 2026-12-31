---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Student portal open gaps

## Release hold · 30 December 2026

The Student portal owner should verify keyboard navigation, visible focus, screen reader feedback and native 200% zoom through record and file access. The school DPO must confirm the current privacy notice and handling responsibilities. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Open gaps

| Area | Gap | Next step |
| --- | --- | --- |
| Requirement status producers | `DocumentSubmissionStatus` allows `superseded` and `waived`, and display and action guards handle both. No use case or route can set either status. Verification used temporary SQL fixtures. | Add an Adviser or Admin requirement workflow that produces both statuses, or document them as unsupported states. |
| Printer output | Binary PDF generation is not implemented. Weekly reports use browser print, HTML and CSV or upload flows. | Keep browser print or add a PDF dependency in a separate slice. |
| Placement extension workflow | Formal placement holds exist. There is no placement or weekly report extension workflow. | Document as unsupported or add schema and staff workflow later. |
| Notification preferences | No per-student notification preference storage exists. The UI states the limit. | Document as unsupported until schema and delivery rules exist. |

## Verification references

See the [implementation checklist](../../IMPLEMENTATION_CHECKLIST.md) for completed phase evidence, the [offer lifecycle tests](../../apps/web/test/integration/offer-lifecycle.integration.test.ts) and [phase 7 deployment tests](../../apps/web/test/integration/deployment-work-records.integration.test.ts) for current coverage. Use the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md) for intended behavior.
