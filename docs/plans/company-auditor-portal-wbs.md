# Company Auditor implementation plan

Draft only. Confirm the [portal decisions](company-auditor-portal.md) before implementation. Track [source gaps](company-auditor-portal-open-gaps.md) separately. Coordinate the shared role migration with [representative work item 1](employer-portal-wbs.md).

| Work | Depends on | Acceptance check |
| --- | --- | --- |
| 1. Staff invitation, role and route transition to /auditor | Q1 | Preserve accounts, authorship and inbound links. Reject disabled staff and unauthorized roles. |
| 2. Queue, assignment and restricted evidence | 1, Q2–Q4 | Race two claims. Only one succeeds. Reject decisions from a previous owner after reassignment. Recheck assignment and file access on each request. |
| 3. Verification package and directory | 2, Q4 | Test one combined registration outcome with no partial approval. Return one file without losing accepted evidence. Test duplicate proposals and a company with no representative. |
| 4. Claims, replacements and protected edits | 3 | Keep approved data during review. Switch access atomically. Deny former access and all representative access to external placements. |
| 5. Evidence renewals and adviser-owned MOA status | 3, Q7 | Test reminders, days 30 and 31, pending review and separate MOA validity. Show read-only MOA status on the company profile. Omit the Agreements page and deny Auditor MOA decisions. Never grant deployment through verification. |
| 6. Posting and company restrictions | 4, 5 | Publish without routine moderation. Test a single takedown separately from suspension. Race suspension against confirmation. Preserve live placements for adviser review. |
| 7. Reports, history, notices and profile | 3–6, Q8 A | Test seven CSV reports. Exclude complaint features from first-release navigation and exports. Reconcile totals with authorized records. Test companies without representatives. Exclude private case material and sensitive identifiers from exports. |

## Verification acceptance checks

| Work | Decisions | Scenario |
| --- | --- | --- |
| 2.1 Queue | Q9–11, Q16 | Exercise all six sources, filters and tabs. Verify both default views and oldest-first ordering. Try to open private details and files before claiming. |
| 2.2 Assignment | Q17–18 | Race automatic release against a review action and Admin reassignment. Recheck current ownership before release. Preserve work and prevent duplicate releases on retry. Test resubmission with an available and an unavailable reviewer. Confirm timing rules before implementation. |
| 3.1 Workspace | Q12–14 | Compare a document with company details. Return one flagged item. Block incomplete approval. Require a single final confirmation for a complete review. |
| 3.2 External evidence and notes | Q15, Q19 | Record a reference and an uploaded file for a student proposal. Verify private notes survive reassignment. Check applicant feedback, files, notifications and exports for leaks. |

## Round 3 acceptance checks

- Work 2.2. Verify the day-four reminder and day-five release. A page view cannot reset the timer. Cancel obsolete reminders after meaningful activity. Wait more than five days in Awaiting revision. Verify no reminder or release. Resubmit and verify a fresh five-day window with the original eligible Auditor.
- Work 3. Return one invalid authorization letter without approving the new company separately. Preserve valid files. Test repeated corrections, feedback, rejection reasons and reason-based reapplication.
- Work 4. Compare duplicate candidates without an automatic merge. Test an authority-only claim. Keep current access pending replacement. Race two approvals and allow one successor. Deny old sessions and file access, preserve authorship and notify both parties. Require a reason and authority evidence. Notify the outgoing representative on submission. Verify approval without Admin or outgoing consent.

## Round 4 acceptance checks

- Work 3, Q35–39. Test all directory filters and tabs with represented and unrepresented companies. Deny direct Auditor creation and edits. Check search, detail, downloads and exports for student disclosures.
- Work 4, Q40–41. Retain approved values during review. Mark a duplicate and verify no automatic transfer of placements, representatives or evidence.
- Work 5, Q42–45. Version checklist changes. Test a new application and a separate compliance request. Compare a day-30 submission still pending on day 31 with no submission. Recheck offer acceptance and publication at the time of action. Approval clears only the evidence restriction.
- Work 6, Q46–49. Test each archival blocker, including an external placement. Race archival against a new commitment. Preserve seasonal companies and authorized history. Test restoration with current and expired evidence. Deny permanent deletion.

## Checks across all work

- Use SvelteKit server loads and named actions through the server bridge and Effect module facades. Follow [ADR 0002](../adr/0002-six-layer-slices.md).
- Authorize every operation by role, record, field and state. Reject stale decisions. Save decisions, audit records and notification intent together. Keep evidence contents and secrets out of logs.
- Use integration tests for policy, concurrency, file grants and cross-role changes. Verify browser workflows with synthetic data, keyboard access, readable validation, pending states and action-specific feedback.
- Test bounded lists and exports, retry-safe reminders, Philippine time boundaries and immutable review history. Confirm school retention and privacy rules before production.
