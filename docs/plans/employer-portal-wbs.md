---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Company Representative delivery plan

Use the [approved decisions](employer-portal.md) and [current gaps](employer-portal-open-gaps.md) together. Each item includes domain rules, persistence, transport, interface states and tests. An approved decision alone does not close a work item.

| ID | Work | Depends on | Acceptance evidence |
| --- | --- | --- | --- |
| 1 | Restore Company Auditor and replace Employer with Company Representative across identity, roles, sessions, navigation, links and fixtures. Preserve history with incremental migrations. | None | Migrate a disposable populated copy. Verify five role homes, legacy links, forbidden cross-role access, historical records and permission grants. |
| 2 | Build the responsive workspace, account controls, command search and overview. | 1 | New, pending, returned, approved and failed reads show truthful next actions. All count links preserve their filters. |
| 3 | Split personal registration from resumable company search, registration, claim and replacement. Add legal identity, contacts, structured addresses and branches. | 1 | Concurrent attempts cannot create two active representatives. Replacement revokes all old file and record access. No disclosure through search. |
| 4 | Add configurable evidence, declaration, one review package, one registration outcome, corrections, expiry reminders, MOA and public profile preview. | 3 | Check renewal on day 30 and restriction on day 31 without renewal. Verify several organization types, existing approval reuse, targeted resubmission, protected changes and restricted evidence. |
| 5 | Implement posting drafts, shared skills and programs, location targets, preview, duplication, scheduled publishing, correction history and Auditor takedown. | 2–4 | Save and resume a draft. Verify direct publication and recheck authorization at scheduled execution. Lock targets and locations on first publication. |
| 6 | Share branch intake rules with discovery, bookmarks, applications, reminders and closure jobs. | 5 | Submit through April 7 for a March 31 deadline. Check target grace, earlier cutoff, override, extension, manual close and reopening with delayed jobs. |
| 7 | Implement application table, board, split view, shared files, comparisons, rejection and bulk decisions. | 5–6 | One live attempt per student per posting. Preserve prior submitted copies. Verify permissions for every action and partial bulk failures. |
| 8 | Persist interview rounds, schedule changes, attendance, reminders and contextual messages. | 7 | Attendance without RSVP succeeds. Rescheduling preserves the original until approval. Absence has no automatic penalty. |
| 9 | Issue offers, generate letters, accept optional PDFs, extend by request in messages, handle expiry and reissue. | 7 | Accept ten otherwise valid offers for five target slots. Confirm changed branch consent. Reject stale responses. No private competitor details. |
| 10 | Share atomic placement confirmation across internal and external paths. | 9 | Race two confirmations for one student. Exactly one placement survives. Close competing paths and upcoming interviews together. No premature attendance. |
| 11 | Deliver authorized roster, branch and term filters, progress, external placement exclusion and audited CSV. | 10 | Verify a company claim and replacement expose no external records, counts or files. Check historical access, filtered export, safe cells and file denial after replacement. |
| 12 | Support company evidence, MOA alternatives, physical certificate issuance without Adviser chat. | 11 | Test evidence reuse, physical signatories and denied BSIS PEF upload or score access. |
| 13 | Complete account settings, notifications, inbox and calendar across features. | 2, 4, 8–12 | Check participant revocation, message isolation, required and optional delivery, time zones and duplicate prevention. |
| 14 | Release verification | 1–13 | Run focused integration and browser tests on isolated databases. Check keyboard, reduced motion, focus, light and dark themes, 390 and 1440 px and mobile zoom. Record unresolved failures. |

## Engineering constraints

The transport decision is settled in [ADR 0002](../adr/0002-six-layer-slices.md), which allows named form actions for both portals. Follow [ADR 0002](../adr/0002-six-layer-slices.md) and [ADR 0003](../adr/0003-design-system.md). Keep use cases and policies in their owning Effect modules. Decode contracts with Effect Schema. Keep role and company scope checks inside each use case. Apply each state change, audit record and delivery intent atomically. Keep UI state separate from persistent business decisions. Use the existing school design system.

Check schema and data migrations on disposable databases. Test simultaneous changes, interrupted submissions and expired sessions. Keep the existing migration chain and the frozen historical requirements intact.

## Shared acceptance checks

Verify these handoffs with both roles. Keep evidence tied to the tested revision. These are planned checks.

| Representative work | Student work | Scenario and evidence |
| --- | --- | --- |
| 1–4 | 1.1–1.5, 3.1–3.2 | Claim an existing verified organization, replace its representative and retry a former account's deep link, file and search. Check that external records remain private. |
| 5–6 | 2.1–2.2 | Compare posting preview, directory, saved results and submission at both grace boundaries. Exercise one branch closing while another accepts. |
| 7–8 | 1.3–1.4, 2.2 | Replace a library file after submission, compare exact shared versions, test a new attempt, request a time change and attend without RSVP. |
| 9–10 | 2.2–2.3, 3.3 | Extend an offer, propose an alternate branch and race two confirmations. Verify one accepted branch, generic competing notice and no stale invitations. |
| 11–12 | 4.1 and later placement work | Reuse signed company evidence without exposing the folder. Check actual start, carry-over once, 430-credit BSIS reminder, completion audience and adviser authority. |
| 13–14 | All affected work | Verify access on both sides of each thread, changed deadlines, stale links, failed retries and a former representative's export attempt. |

Verify the [final decisions](cross-portal-workflows.md#final-decision-round). Check end-of-day intake, individual resolution after closure, automatic interview cancellation, immediate file denial after rejection or withdrawal, and return to Draft after failed verification. Keep [school policy items](cross-portal-workflows.md#school-policy-follow-up) separate.

## Cross-role acceptance checks

Test personal and business Account email, self-registration, required OTP and Auditor-reviewed identity changes. Simulate a vacancy with upcoming interviews and a pending application. Cancel interviews and reminders exactly once. Allow the eligible successor to reschedule without exposing external interns.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
