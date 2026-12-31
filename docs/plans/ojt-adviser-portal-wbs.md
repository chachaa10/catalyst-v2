---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# OJT Adviser implementation plan

First-release work breakdown through Q116. Start with the [role decisions](ojt-adviser-portal.md) and [source gaps](ojt-adviser-portal-open-gaps.md). These are future acceptance checks.

| Work | Depends on | Acceptance scenario |
| --- | --- | --- |
| 1. Assignment and permission checks | Q1–7 | Cover all current and new sections. Test another program in the same term, competing owners, revocation, reassignment and term closure. |
| 2. Home, roster and student detail | 1, Q3, Q8 | Include authorized students before placement. Reconcile counts and lists. Hide private messages and journal text. Test empty, loading, retry and mobile states. |
| 3. External review and placement handoff | 1–2 | Reuse verification or route a new host to the Auditor. Return evidence for correction. Require student confirmation. Keep representatives outside the external path. |
| 4. MOA, requirements and templates | 1 | Test agreement expiry, program and workplace coverage, scoped versions, deadline changes and evidence revisions. Preserve prior submissions. |
| 5. Attendance and clearance | 3–4 | Test shared coverage and both placement paths. Allow recording with confirmed notarized MOA. Withhold credit while mandatory initial items remain open. |
| 6. Weekly work and hours | 5 | Verify accumulated weeks independently. Preserve regular credit when overtime is pending. Reject stale evidence and duplicate credit. |
| 7. Restricted dates | 5–6 | Block only formal hold dates. Preserve previous credit. No exit requests or automatic holds on normal MOA expiry. |
| 8. Completion and history | 6–7 | Prevent completion from narrative approval alone. Protect evaluation content. Recheck every mandatory item and record an explicit completion decision. |
| 9. Communication, reporting and settings | 1–2 and owning workflows | Verify scheduled announcements, inquiries, contextual replies, notifications, authorized exports and current profile permissions. Recheck recipients after reassignment. |
| 10. End-to-end review | 1–9 | Walk through both paths across all five roles, including permission loss, concurrent decisions, failed uploads, retries and historical access. |

## Round 1 acceptance checks

- Q1–2. Assign two programs to one Adviser. Reject a second owner for either program and term. Check counts, files, searches and direct records across authorized sections and an unrelated program.
- Q3–4. Confirm that monitoring exposes counts without recruitment details. With no Adviser, accept a valid internal offer, queue an external review on a separate student, allow uploads, notify Admin and deny deployment.
- Q5–6. Reassign with a pending week and approved credit. Reject stale decisions by the former Adviser. Verify both notices and original authorship. Close a term and keep only the unfinished placement accessible to its original Adviser.
- Q7. Distinguish default and override permissions. Require justification and preserve the actor, old and new values. Retain the original confirmed target in history under Q29–31.
- Q8. Reconcile the dashboard, review queue, student roster and reports for the same authorized scope.

## Round 2 acceptance checks

- Q9–10. Route legacy missing sections to Admin. Enroll a continuing intern in a new section. Verify that only the original Adviser can decide the existing placement until explicit reassignment.
- Q11–12 revised. Check program-wide preparation across sections. Deny cross-program reads outside assignments and individual overrides.
- Q13–14. Test all navigation groups, first selection, return visit, revoked section and empty assignment states. Prevent stale section data from appearing during a switch.
- Q15–16. Test stage-specific tabs and direct links. Separate routine pending work from critical and overdue alerts. Keep ordinary recruitment inactivity outside the attention list.

## Round 3 acceptance checks

- Q17–20 revised. Test pre-lock preview, stale updates and notifications. Verify a subsequent cohort change never alters a locked target.
- Q21. Open a prior semester and section. Resume an unfinished placement with the same Adviser, target history and hours. Deny unrelated prior records.
- Q22–26. Reconcile cards, filtered queues and rosters. At 320 credited and 40 pending against 486 show 166 remaining. Allow selected weeks for one student. Deny bulk completion.
- Q27–28. Deduplicate overlapping manual and scheduled reminders. Keep communication on authorized records without private notes.

## Round 4 acceptance checks

- Q29–32. Lock a 486-hour example before semester start. Record 350 credited hours. After semester close, keep 136 remaining and allow continued authorized attendance under the original Adviser. Reject retroactive edits. Ensure no company end date is required.
- Q33–40. Exercise both pathways with duties unrelated to the program. Confirm no relevance-based rejection, no discovery page and no forced cancellation. Verify evidence checks and the shared placement list. Test a request conversation separately from a formal revision.

## Round 5 acceptance checks

- Q41–43. Test multiple students covered by one MOA. Present the blank school template before filling it out. Verify signatures, notarization, student upload and Adviser approval. A revision request from the host must not automatically cancel the placement.
- Q44. Check acceptance, signed notarized MOA and SCR, combined ID copies and fourth-year first-semester COM. Test paper instructions separately from file constraints. Deny representative access to private evidence. Return one item and retain other approvals.
- Q45–49. Publish from a filtered dashboard and verify all assigned sections receive the requirement. Exclude other sections. Test each deadline mode, strict exceptions, flexible late marking and archived template history.

## Round 6 acceptance checks

- Q50–55. Check agreement reuse across covered programs, locations, expiration terms and a host without fixed expiry. Deny access to unassigned programs’ student files. Test early template access and no cancellation after confirmation.
- Q56–60. Require five items with one combined ID upload. Track digital and physical states separately. Return one file and preserve four approvals.
- Q61–62 revised. Confirm notarized coverage with outstanding SCR. Verify Week 1 and derive start without credit. Complete the SCR and release eligible credit exactly once on either route.

## Delivery checks

- Follow [ADR 0002](../adr/0002-six-layer-slices.md) and [ADR 0003](../adr/0003-design-system.md). Trace the route, server bridge, core service and persistence for each decision.
- Apply server-side scope checks on every read and mutation. Reject stale submissions. Preserve decision, audit history and notification intent together. Keep private data out of logs and email.
- Use Philippine calendar boundaries and integer minutes. Test cross-midnight records and weekly boundaries. Verify protected file delivery, scoped exports, accessible keyboard actions and narrow screens.
- Include messages, notices, access checks and tests with the owning work item. Record static evidence separately from runtime acceptance.

## BSIS acceptance checks

- Review both revised and company-authored agreements. Test all four submission modes, including linked shared evidence without duplicate uploads.
- Test Saturday midnight, partial weeks, a Wednesday off, seven duty days and a batch with one returned week. For 40 regular and eight pending hours, verify 40, then approve a covering letter and reconcile to 48 once. Denial leaves 40.
- At 430 rendered but 390 credited, prompt checking only. At 430 official, mark the physical PEF signed. Reject missing score or signature. At 435 accept the student scan, correct the score directly and keep the placement ongoing.
- At 486 require the certificate, mandatory appendices, applicable softbound receipt and explicit completion. Test pre-check modes and 510 actual versus 500 credited. Verify targeted announcements never reach unassigned students.

## Round 7 acceptance

Test one continuing student and a new starter after the same MOA expires. Preserve the former’s evidence and require current coverage for the latter. Test ordinary absence versus restricted dates. No misconduct timer, company suspension or placement exit action is available.

## Round 8 acceptance

Select nine valid weeks from ten and return the tenth for a mismatched total. Verify alternate mobile preview and message-based reopening before completion. Test replacement scan versus changed content and late labels with and without deadlines.

On each placement path test physical certificates reporting 485, 486 and 490 hours. Only the last two satisfy the certificate automatically. Neither increases official credit. Verify section comments, one-step receipt and approval, disabled completion for missing evidence, recorded Narrative date and permanent read-only history.

## Round 9 acceptance

- At 430 recorded but 420 credited keep the PEF locked. At 430 credited unlock and notify once even after replay. No Adviser action is required.
- Schedule for a progress group with 20 eligible students. Publish to the 28 eligible at delivery after rechecking assignment. Test Edited labels, all attachment types and no acknowledgment queue.
- Block unsolicited messages and direct Adviser–Representative threads. Group 150 WARs from 40 students by activity with scoped links. Verify configurable email.
- Test all ten [report views](ojt-adviser-portal.md#reports), applicable filters, selected columns and three manual formats. Verify the consolidated masterlist. Deny scores after reassignment and prevent spreadsheet formula injection. No scheduled delivery or secondary analytics dashboard.

## Round 10 release checks

| Work | Acceptance |
|---|---|
| 1, 9 | Exercise first-login email OTP, invalid or expired codes, reauthentication, session revocation and sign-out. Verify protected access fails until verification. Reject edits to Admin-managed fields even by direct request. |
| 2 | Reconcile five summary counts and seven action queues with filtered lists in the authorized section. Test the combined weekly work page and distinct student tabs. No charts or standalone history pages. |
| 2, 8 | Switch semesters with one unfinished and one completed record. Preserve the original target and responsible Adviser for ongoing work. Deny writes to completed records. Verify scoped history after reassignment. |
| 10 | Check the [exclusions](ojt-adviser-portal.md#round-10-decisions) across role navigation, links, notifications, reports and server actions. Verify Student handoffs, Auditor status-only access, representative isolation and Admin assignment boundaries. |

## Cross-role acceptance checks

Test two programs in one term and a new section under an existing owner. Block a 550-hour target under a 500-hour cap. Freeze threshold, target and applicable ceiling together. Preserve PEF and evidence on credit reductions. Confirm automatic deployment counting after Week 1 verification and one-way Admin announcements.

See the [delivery roadmap](../specification/IMPLEMENTATION_ROADMAP.md) and [audit decisions](../specification/DECISION_REGISTER.md).
