---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Company Auditor implementation plan

Planned implementation of the [portal decisions](company-auditor-portal.md) through Q97. Track [source gaps](company-auditor-portal-open-gaps.md) separately. Coordinate the shared role migration with [representative work item 1](employer-portal-wbs.md).

| Work | Depends on | Acceptance check |
| --- | --- | --- |
| 1. Staff invitation, role and route transition to /auditor | Q1 | Preserve accounts, authorship and inbound links. Reject disabled staff and unauthorized roles. |
| 2. Queue, assignment and restricted evidence | 1, Q2–Q4 | Race two claims. Only one succeeds. Reject decisions from a previous owner after reassignment. Recheck assignment and file access on each request. |
| 3. Verification package and directory | 2, Q4 | Test one combined registration outcome with no partial approval. Return one file without losing accepted evidence. Test duplicate proposals and a company with no representative. |
| 4. Claims, replacements and protected edits | 3 | Keep approved data during review. Switch access atomically. Deny former access and all representative access to external placements. |
| 5. Evidence renewals and adviser-owned MOA status | 3, Q7 | Test reminders, days 30 and 31, pending review and separate MOA validity. Show read-only MOA status on the company profile. Omit the Agreements page and deny Auditor MOA decisions. Never grant deployment through verification. |
| 6. Posting restrictions | 4, 5 | Test individual takedown, correction and republication. Preserve existing placements. |
| 7. Dashboard, reports, messages, search, history, notices and settings | 3–6, Q8 A | Test seven CSV reports. Exclude complaint features from first-release navigation and exports. Reconcile totals with authorized records. Test companies without representatives. Exclude private case material and sensitive identifiers from exports. |

## Verification acceptance checks

| Work | Decisions | Scenario |
| --- | --- | --- |
| 2.1 Queue | Q9–11, Q16 | Exercise the six original request types, filters and all six tabs. Verify both default views and oldest-first ordering. Try to open private details and files before claiming. |
| 2.2 Assignment | Q17–18 | Race automatic release against a review action and Admin reassignment. Recheck current ownership before release. Preserve work and prevent duplicate releases on retry. Test resubmission with an available and an unavailable reviewer. Apply the Q20–23 timer rules. |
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

## Round 5 acceptance checks

- Work 4, Q50. Submit a student proposal for an unrepresented host. Verify no direct edit, no new representative access and no change before approval.
- Work 5, Q51–52. Return a timely renewal after day 30. Verify one seven-day correction window across repeated returns. A renewal must never lift a posting takedown.
- Work 6, Q53–55. Take down one of two postings. Test read-only applications, offer blocking, interview cancellation, participant notices, correction review and preserved placements. Verify the unaffected posting still operates.
- Q56–67 superseded. Exclude company suspension and reinstatement from actions, queues and analytics.


## Round 6 acceptance checks

- Work 3. Verify a student-registered host without a representative account. Test existing verification reuse and deny all external placement access to representatives.
- Test timely corrections and repeat returns under Q68.
- Work 7. Reconcile dashboard cards and filtered report totals. Compare preview and CSV across pages. Recheck permissions at export. Test immediate delivery, daily grouping and optional email preferences.
- Work 7. Open one conversation through Messages and its record. Revoke access on reassignment. Test cross-Auditor history, restricted links, immutable corrections, configuration versioning and Admin-only controls.

## Round 7 acceptance checks

| Work | Decisions | Evidence required |
| --- | --- | --- |
| 1–2. Staff continuity | Q89–90 | Race two deactivations with two active Auditors. Keep at least one active. Block the last deactivation without releasing work. On success revoke sessions, links and previews, notify Admin and preserve decisions. Requeue unfinished work and later resubmissions. |
| 2–3. Review | Q83, Q92–93 | Verify a student proposal without a representative. Deny bulk mutations and original file downloads, including direct URLs. Recheck preview access after release or reassignment. |
| 4–6. Recruitment continuity | Q88, Q91 | Deactivate a representative without a successor. Block recruitment, preserve company eligibility for external hosts and active placements, notify affected users and test a new claim. Exercise reconsideration through existing records. |
| 7. Reports | Q84–87 revised | Reuse operational filters. Verify aggregate privacy and scoped CSV totals without a second dashboard. |
| 7. Navigation and search | Q94–96 | Test desktop and mobile claim, preview, correction and decision flows. Exercise keyboard navigation, retries, permission changes and empty searches. Check suggestions and counts for leaks. |

## Checks across all work

- Use SvelteKit server loads and named actions through the server bridge and Effect module facades. Follow [ADR 0002](../adr/0002-six-layer-slices.md).
- Authorize every operation by role, record, field and state. Reject stale decisions. Save decisions, audit records and notification intent together. Keep evidence contents and secrets out of logs.
- Use integration tests for policy, concurrency, file grants and cross-role changes. Verify browser workflows with synthetic data, keyboard access, readable validation, pending states and action-specific feedback.
- Test bounded lists and exports, retry-safe reminders, Philippine time boundaries and immutable review history. Confirm school retention and privacy rules before production.

## BSIS isolation checks

Approve a host with no agreement and verify attendance remains locked. Submit revised terms and verify no automatic suspension. Confirm that WARs, letters and PEF scans create no Auditor tasks. Test direct links and exports for academic evidence denial.

## Cross-role acceptance checks

Verify school reviewer migration, link activation, permanent password and first-login OTP. Confirm protected email changes verify new ownership. Race replacement against vacancy cancellation. Preserve application history and enforce one current representative.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
