---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Catalyst first-release specification

This is the entry point for the five-role product baseline. It describes intended behavior. [Project status](../../PROJECT_STATUS.md) records the earlier implementation inventory.

| Question | Authoritative reference |
| --- | --- |
| Which decision supersedes an earlier interview? | [Audit decision register](DECISION_REGISTER.md) |
| What identifies a record and who owns it? | [Domain model](DOMAIN_MODEL.md) and [glossary](../../GLOSSARY.md) |
| What must always be true? | [Business rules](BUSINESS_RULES.md) |
| Who can act or view records? | [Role permissions](ROLE_PERMISSIONS.md) |
| Which event changes a record? | [Workflow lifecycles](WORKFLOW_LIFECYCLES.md) |
| Who receives each notice? | [Notification rules](NOTIFICATION_RULES.md) |
| What should be delivered together? | [Implementation roadmap](IMPLEMENTATION_ROADMAP.md) |

## How to use the baseline

Audit D1–D22 control conflicts with older interviews. Shared specifications own cross-role rules. Portal plans supply screen behavior, detailed exceptions and acceptance examples. WBS files describe future tasks. Gap trackers record verification work. Pruned requirement files remain in git history for background. Retain applicable security and quality requirements including [SEC-03](../requirements/Catalyst-Non-Functional-Requirements-v2.md#security). Never infer permission from a legacy route.

## Five responsibilities

- [Admin](../plans/admin-portal.md) prepares school records, programs, staff and enrollment. Internship oversight is aggregate only.
- [Company Auditor](../plans/company-auditor-portal.md) verifies hosts and representative authority and resolves verification changes.
- [Company Representative](../plans/employer-portal.md) recruits for one company and sees eligible internal interns.
- [Student](../plans/student-portal.md) chooses a host through recruitment or external registration, confirms one placement and submits evidence.
- [OJT Adviser](../plans/ojt-adviser-portal.md) manages MOA coverage, official credit, evaluation and completion.

Both pathways converge on academic review. The [BSIS baseline](../plans/bsis-ojt-cross-role-draft.md) comes from IS 181. Do not extrapolate its numeric settings to other programs.

## Release boundaries

Exclude post-confirmation transfer, termination, company suspension, complaints, supervisor accounts, Admin individual placement management, dedicated privacy intake and custom roles. Keep account corrections. The archived policy drafts cannot supply current production acceptance text. School-approved policies and real-data responsibilities remain outstanding before live rollout.
