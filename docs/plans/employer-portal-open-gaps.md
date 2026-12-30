# Company Representative implementation gaps

## Release hold · 30 December 2026

Package 5.1 remains open. The deployment operator should record recurring production worker calls and the resulting scheduled posting transitions. A local invocation cannot establish recurrence. See the [release decision](../../PROJECT_STATUS.md#phase-8-release-decision) and [cross-role checks](../reviews/phase-8-cross-role.md).

## Earlier findings

See the [final decisions](cross-portal-workflows.md#final-decision-round) and [school policy items](cross-portal-workflows.md#school-policy-follow-up). This is a delivery record for the [approved portal](employer-portal.md). The IDs refer to the [work breakdown](employer-portal-wbs.md). A partial implementation still needs acceptance evidence.

| Work | Current gap | Required check |
| --- | --- | --- |
| 1 | Role and route migration remains planned. Current code uses employer and company_manager. Physical identifiers and historical evidence need compatibility. | Verify role grants, legacy redirects, existing account access and migration against populated test data. |
| 2 | The original home only listed memberships. Navigation declarations alone do not deliver workflows. | Exercise the workspace as unlinked, authorized and restricted accounts. |
| 3–4 | Sign-up creates a private company draft. [Registration](../../apps/web/src/routes/%28company-representative%29/company-representative/registration/+page.server.ts) searches the verified directory before submission. Representatives can prepare drafts, submit branches and two JPEG proofs and correct returned items. [Registration e2e](../../apps/web/test/e2e/registration.e2e.spec.ts) follows a correction to approval. [Claim and replacement](../../apps/web/test/e2e/authority.e2e.spec.ts) and [queue integration](../../apps/web/test/integration/verification-queue.integration.test.ts) cover directory matches, outgoing access until approval, protected changes and denied reads after replacement. | Confirm the evidence matrix and file formats with the school. Verify active session revocation on replacement through the real auth transport. |
| 5–6 | Branch drafts can be scheduled, cancelled and recovered after a failed attempt. The authenticated worker route processes due schedules in local tests. [Branch intake](../../apps/web/test/integration/posting-takedown.integration.test.ts) covers both clocks, Keep open and reopening. [Concurrent confirmations](../../apps/web/test/integration/offer-lifecycle.integration.test.ts) start one countdown and exercise trigger, reminder and closure jobs. | Verify the production scheduler calls the worker route. Check the migration against populated historical placement data. |
| 7–8 | Application summaries lose some distinct outcomes. Interview scheduling uses audit metadata. Review notes may reach student timelines. | Preserve exact attempts and interview events. Show only intended student feedback. Keep internal audit metadata private. Add no private recruitment notes. |
| 9–10 | [Offer tests](../../apps/web/test/integration/offer-lifecycle.integration.test.ts) cover issued terms, letters, alternate branch consent, closure and acceptance above target. Pending offers reserve no places. | Verify generic unavailability for competing companies in both race orders. [Reporting tests](../../apps/web/test/integration/placements-reporting.integration.test.ts) cover external privacy after claim and replacement. |
| 11–12 | The placement reader scopes by company alone and substitutes confirmation for missing dates. Document handoff and external placement exclusion need end-to-end coverage. | Deny all representative access to external placements. Check official start, semester end reference, hold visibility and confidential evidence. |
| 13–14 | Inbox use cases include student-specific authorization. Cross-role permissions and delivery need independent tests. | Confirm navigation, protected files, mobile behavior, retry safety and diagnostics. |

## School policy before production

Confirm the organization evidence matrix, sole proprietor eligibility, timing of MOA coverage per program, physical evaluation handoff and student-only BSIS scan upload, signatures and retention with LCC. [Philippine source notes](philippine-host-evidence.md) distinguish regulatory guidance from school choices. No questionnaire or branch suitability workflow is approved.

## BSIS checks

Trace fixed reminder thresholds and representative evaluation uploads. Check that a representative cannot submit a certificate separately from excluded external placements and school-only credit decisions.

## Cross-role verification backlog

Trace legacy employer account migration through invitations, links and history. Verify recovery cannot bypass protected email review. Recheck pending interviews, reminders and applications after loss of authority.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
