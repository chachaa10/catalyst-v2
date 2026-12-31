---
status: completed
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# School readiness review

**HOLD — synthetic records only.** 30 December 2026 · [Issue 186](https://github.com/chachaa10/catalyst-v2/issues/186) · Application revision 9732e1ab. Codex reviewed the repository. The school retains release authority. The roles below are proposed evidence owners. No individual appointment or approval was verified.

## Evidence required before rollout

| Key | Observation | Proposed owner and missing evidence |
| --- | --- | --- |
| terms | [D21](../specification/DECISION_REGISTER.md) marks the prior text stale. The [built-in copy](../../packages/core/src/modules/identity/domain/built-in-copy.ts) has no publication date. | School administration must supply approved Terms, version, effective date and a match to the deployed acceptance screen. |
| privacy | The [public page](../../apps/web/src/routes/privacy/+page.svelte) uses [built-in content](../../apps/web/src/lib/documents/privacy-notice.ts). No replacement notice is recorded. | School data protection officer (DPO) must supply the approved notice, version, date and publication evidence. |
| responsibility | [Admin Q52](../plans/admin-portal.md) excludes a privacy case handler from release one. Account correction is a separate service. | Administration and DPO must identify responsible staff, contact routes, lawful bases, rights handling and incident escalation. |
| retention | [Tests](../../apps/web/test/integration/file-retention.integration.test.ts) verify a 365-day file default, explicit null and protection of referenced files. | Records officer and DPO must approve periods by record class, evidence handling, exceptions, backup retention and disposal. |
| hosting | [COST-01 and PRIV-01](../requirements/Catalyst-Non-Functional-Requirements-v2.md) describe the planned Workers, R2, Neon, GitHub Actions and mail services. | IT and DPO must verify actual providers, regions, processors, transfers and approved arrangements. |
| recovery | [Local recovery](phase-8-recovery.md) passed on synthetic records. | IT must name a primary operator and alternate and provide hosted restore, encrypted backup and monitoring evidence. |
| programs | [BSIS IS 181](../plans/bsis-ojt-cross-role-draft.md) covers its cohort only. [Tests](../../apps/web/test/integration/cohort-settings.integration.test.ts) verify freezing and late entrants. | Program heads must approve hours, evaluation threshold and credit ceiling by program and term before activation. Compare the signed values to the frozen settings. |
| weekOne | [D13](../specification/DECISION_REGISTER.md) protects signed history. [Week 1 deployment](../../apps/web/test/integration/deployment-work-records.integration.test.ts) is tested. | OJT coordinator must decide which date applies after revision and how to reconcile deployment, hours and signed versions. |
| modes | The same suite checks four submission modes. The [cross-role plan](../plans/bsis-ojt-cross-role-draft.md) leaves changes during work open. | OJT coordinator must specify effective timing and treatment of pending, returned and accepted evidence for each affected cohort. |

## Recheck

Run `bun scripts/school-readiness.ts` with no file to reproduce the empty evidence review. It returned exit 1 with all nine items missing. For a later review pass a private JSON file path as the first argument. Use the keys above. Each value needs status, reference, approver and date (YYYY-MM-DD). Use approved status only for a signed current decision. Keep personal records and policy text out of Git.

The [synthetic test](../../apps/web/test/school-readiness.test.ts) removed retention from a complete set. Only retention remained on hold, with its owner and missing schedule. A stale draft reference also failed. The checker screens metadata. It cannot authenticate a signature or check the contents of the referenced document. A complete set is ready for human review only. Verify the originals and deployed revision before recording a separate school decision.

Automated checks passed 21 readiness and policy unit tests and 46 cohort, retention and work-record integration tests. No school approval meeting, hosted configuration inspection or live publication was performed. Keep [package 8.6](../../IMPLEMENTATION_CHECKLIST.md) open.
