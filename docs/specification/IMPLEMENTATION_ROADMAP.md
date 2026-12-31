---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Implementation roadmap

Proposed dependency order for future delivery. No application changes or runtime verification are recorded here. Use [project status](../../PROJECT_STATUS.md) for the original inventory and the [decision register](DECISION_REGISTER.md) for scope.

Track each phase and its work packages in the [implementation checklist](../../IMPLEMENTATION_CHECKLIST.md). The phase numbers match the table below.

## Delivery sequence

| Phase | Depends on | Deliver together | Exit evidence |
| --- | --- | --- | --- |
| 1. Identity and boundaries | Baseline | Inventory role values, routes, invitations, sessions and actor history. Map legacy users, reconcile conflicts, provision one Admin and remove excluded Admin placement and privacy actions. | Compare actor and record counts before and after a migration rehearsal. Prove old links cannot restore forbidden actions. Verify rollback on a copy. |
| 2. Account delivery | 1 | Student and staff activation, representative registration, MFA, assisted recovery, onboarding, corrections and durable email queue. | Test deferred dispatch, expiry, quota pause, restart, reissue and protected fields across all five roles. |
| 3. Academic setup | 1–2 | Admin terms, programs, curriculum, atomic import, one Adviser per program and term, handoff and joint configuration lock. | Import bad and corrected batches. Add a new section after assignment. Reject a second owner and invalid hour combinations. Verify continuation after rollover. |
| 4. Company eligibility | 1–2 | Auditor verification, representative onboarding, claims, protected changes, external host proposals and vacancy handling. | Verify single-review ownership, last-Auditor protection, external isolation after claim and cancellation without applicant rejection. |
| 5. Placement confirmation | 3–4 | Posting branches, discovery, application, interview, offer and external confirmation workflows. | Race internal and external confirmations. Confirm one placement. Test grace cutoffs, excess acceptances and generic competing outcomes. |
| 6. Deployment and work | 5 | MOA coverage, evidence modes, signed WAR, attendance, overtime authorization, scoped messages and credit release. | With pending SCR, verify Week 1 and count deployment without credit. Clear the folder twice and count each minute once. Test expiry after start. |
| 7. Evaluation and completion | 6 | PEF, certificate, Narrative, corrections, completion, graduation and retention of prior records. | Test 425 after 435, 480 after 490, credit above 500, blocked premature graduation and irreversible completion. |
| 8. Operational review | 2–7 | Finish dashboards, Archive, audit, filtered exports, alerts and settings. Verify announcements and delivery across roles. | Reconcile dashboard counts to original cohorts. Test direct access, revoked sessions, archive visibility, export boundaries and unknown health readings. |

Build authorization, audit records, notices, accessibility and tests alongside each phase. Phase 8 verifies them together. Phases 3 and 4 may proceed independently after their dependencies. Do not retire legacy storage until mapping, rollback and reconciliation checks pass.

## Role work packages

| Role | Tasks | Evidence gaps |
| --- | --- | --- |
| Student | [WBS](../plans/student-portal-wbs.md) | [Gaps](../plans/student-portal-open-gaps.md) |
| Company Representative | [WBS](../plans/employer-portal-wbs.md) | [Gaps](../plans/employer-portal-open-gaps.md) |
| Company Auditor | [WBS](../plans/company-auditor-portal-wbs.md) | [Gaps](../plans/company-auditor-portal-open-gaps.md) |
| OJT Adviser | [WBS](../plans/ojt-adviser-portal-wbs.md) | [Gaps](../plans/ojt-adviser-portal-open-gaps.md) |
| Admin | [WBS](../plans/admin-portal-wbs.md) | [Gaps](../plans/admin-portal-open-gaps.md) |

## Before real-data rollout

Use synthetic records for rehearsals. Confirm school policy ownership, applicable policy text, evidence and retention rules, other programs’ settings, revised Week 1 dates and in-progress submission mode changes. Keep stale policy drafts out of publication. Record actual automated and manual test outcomes separately from these acceptance criteria.
