# Design Discussion Index

Scope: shared (all roles)
Last updated: 2026-11-18
Status: Draft

## 1. Design summary

The design turns the confirmed plan into build-ready screens, data, rules, and states.
Part A sets the shared foundation once.
Part B designs one role at a time.
Part C checks the cross-role flows and the coverage.
Every design item traces to a planning ID.

## 2. Progress tracker

| Area | Status | Coverage |
| --- | --- | --- |
| Part A: Shared foundation | Done | 100% |
| Part B1: Admin | Done | 100% |
| Part B2: OJT Adviser | Done | 100% |
| Part B3: Student | Done | 100% |
| Part B4: Employer | Done | 100% |
| Part B5: Company Auditor | Done | 100% |
| Part C: Integration review | Done | 100% |
| **Overall** | **Done** | **100%** |

## 3. Document map

| File | Description | Last updated |
| --- | --- | --- |
| [shared/architecture-overview.md](docs/design/shared/architecture-overview.md) | Boundaries, actors, modules, and the system context | 2026-11-18 |
| [shared/technology-choices.md](docs/design/shared/technology-choices.md) | Each chosen tool with a reason and an alternative | 2026-11-18 |
| [shared/data-model.md](docs/design/shared/data-model.md) | Stored items, their fields, and their links | 2026-11-18 |
| [shared/permissions-matrix.md](docs/design/shared/permissions-matrix.md) | One matrix for every role, resource, and action | 2026-11-18 |
| [shared/authentication-and-sessions.md](docs/design/shared/authentication-and-sessions.md) | Sign-in, invitation, password, and session rules | 2026-11-18 |
| [shared/notification-design.md](docs/design/shared/notification-design.md) | Events, templates, channels, and timing | 2026-11-18 |
| [shared/file-handling.md](docs/design/shared/file-handling.md) | Upload, scan, storage, access, and retention | 2026-11-18 |
| [shared/audit-log-design.md](docs/design/shared/audit-log-design.md) | What is logged, the row fields, and the retention | 2026-11-18 |
| [shared/reporting-and-exports.md](docs/design/shared/reporting-and-exports.md) | The five reports, their filters, and the export | 2026-11-18 |
| [shared/navigation-and-layout.md](docs/design/shared/navigation-and-layout.md) | The shell, the page anatomy, and the state patterns | 2026-11-18 |
| [shared/security-and-privacy.md](docs/design/shared/security-and-privacy.md) | Data classes, threats, controls, and privacy duties | 2026-11-18 |
| [shared/non-functional-design.md](docs/design/shared/non-functional-design.md) | Speed, uptime, backup, access, and devices | 2026-11-18 |
| [shared/design-decisions.md](docs/design/shared/design-decisions.md) | The decision index and the full decision entries | 2026-11-18 |
| [shared/plan-change-requests.md](docs/design/shared/plan-change-requests.md) | Planning facts that the design must change | 2026-11-18 |
| [shared/parked-for-later.md](docs/design/shared/parked-for-later.md) | Items that belong to a later role or release | 2026-11-18 |
| [shared/traceability-matrix.md](docs/design/shared/traceability-matrix.md) | Every story and the design items that cover it | 2026-11-18 |
| [shared/glossary.md](docs/design/shared/glossary.md) | The design terms and the terms to keep apart | 2026-11-18 |
| [shared/integration-review.md](docs/design/shared/integration-review.md) | The Part C flows, conflicts, and readiness check | 2026-11-18 |
| [01-admin/01-screen-list-and-navigation.md](docs/design/01-admin/01-screen-list-and-navigation.md) | Screens, purpose, and the navigation map | 2026-11-18 |
| [01-admin/02-screen-details.md](docs/design/01-admin/02-screen-details.md) | Information, actions, and the four states | 2026-11-18 |
| [01-admin/03-forms-and-validation.md](docs/design/01-admin/03-forms-and-validation.md) | Fields, rules, and exact error messages | 2026-11-18 |
| [01-admin/04-workflow-and-status-design.md](docs/design/01-admin/04-workflow-and-status-design.md) | System steps, status changes, and failures | 2026-11-18 |
| [01-admin/05-rules-permissions-notifications.md](docs/design/01-admin/05-rules-permissions-notifications.md) | Rule checks, permissions, notices, reports, and audit | 2026-11-18 |
| [01-admin/06-edge-case-handling.md](docs/design/01-admin/06-edge-case-handling.md) | Failure paths and recovery for each workflow | 2026-11-18 |
| [01-admin/open-questions.md](docs/design/01-admin/open-questions.md) | Design questions that still need an answer | 2026-11-18 |
| [02-ojt-adviser/01-screen-list-and-navigation.md](docs/design/02-ojt-adviser/01-screen-list-and-navigation.md) | Screens, purpose, and the navigation map | 2026-11-18 |
| [02-ojt-adviser/02-screen-details.md](docs/design/02-ojt-adviser/02-screen-details.md) | Information, actions, and the four states | 2026-11-18 |
| [02-ojt-adviser/03-forms-and-validation.md](docs/design/02-ojt-adviser/03-forms-and-validation.md) | Fields, rules, and exact error messages | 2026-11-18 |
| [02-ojt-adviser/04-workflow-and-status-design.md](docs/design/02-ojt-adviser/04-workflow-and-status-design.md) | System steps, status changes, and failures | 2026-11-18 |
| [02-ojt-adviser/05-rules-permissions-notifications.md](docs/design/02-ojt-adviser/05-rules-permissions-notifications.md) | Rule checks, permissions, notices, reports, and audit | 2026-11-18 |
| [02-ojt-adviser/06-edge-case-handling.md](docs/design/02-ojt-adviser/06-edge-case-handling.md) | Failure paths and recovery for each workflow | 2026-11-18 |
| [02-ojt-adviser/open-questions.md](docs/design/02-ojt-adviser/open-questions.md) | Design questions that still need an answer | 2026-11-18 |
| [03-student/01-screen-list-and-navigation.md](docs/design/03-student/01-screen-list-and-navigation.md) | Screens, purpose, and the navigation map | 2026-11-18 |
| [03-student/02-screen-details.md](docs/design/03-student/02-screen-details.md) | Information, actions, and the four states | 2026-11-18 |
| [03-student/03-forms-and-validation.md](docs/design/03-student/03-forms-and-validation.md) | Fields, rules, and exact error messages | 2026-11-18 |
| [03-student/04-workflow-and-status-design.md](docs/design/03-student/04-workflow-and-status-design.md) | System steps, status changes, and failures | 2026-11-18 |
| [03-student/05-rules-permissions-notifications.md](docs/design/03-student/05-rules-permissions-notifications.md) | Rule checks, permissions, notices, reports, and audit | 2026-11-18 |
| [03-student/06-edge-case-handling.md](docs/design/03-student/06-edge-case-handling.md) | Failure paths and recovery for each workflow | 2026-11-18 |
| [03-student/open-questions.md](docs/design/03-student/open-questions.md) | Design questions that still need an answer | 2026-11-18 |
| [04-employer/01-screen-list-and-navigation.md](docs/design/04-employer/01-screen-list-and-navigation.md) | Screens, purpose, and the navigation map | 2026-11-18 |
| [04-employer/02-screen-details.md](docs/design/04-employer/02-screen-details.md) | Information, actions, and the four states | 2026-11-18 |
| [04-employer/03-forms-and-validation.md](docs/design/04-employer/03-forms-and-validation.md) | Fields, rules, and exact error messages | 2026-11-18 |
| [04-employer/04-workflow-and-status-design.md](docs/design/04-employer/04-workflow-and-status-design.md) | System steps, status changes, and failures | 2026-11-18 |
| [04-employer/05-rules-permissions-notifications.md](docs/design/04-employer/05-rules-permissions-notifications.md) | Rule checks, permissions, notices, reports, and audit | 2026-11-18 |
| [04-employer/06-edge-case-handling.md](docs/design/04-employer/06-edge-case-handling.md) | Failure paths and recovery for each workflow | 2026-11-18 |
| [04-employer/open-questions.md](docs/design/04-employer/open-questions.md) | Design questions that still need an answer | 2026-11-18 |
| [05-auditor/01-screen-list-and-navigation.md](docs/design/05-auditor/01-screen-list-and-navigation.md) | Screens, purpose, and the navigation map | 2026-11-18 |
| [05-auditor/02-screen-details.md](docs/design/05-auditor/02-screen-details.md) | Information, actions, and the four states | 2026-11-18 |
| [05-auditor/03-forms-and-validation.md](docs/design/05-auditor/03-forms-and-validation.md) | Fields, rules, and exact error messages | 2026-11-18 |
| [05-auditor/04-workflow-and-status-design.md](docs/design/05-auditor/04-workflow-and-status-design.md) | System steps, status changes, and failures | 2026-11-18 |
| [05-auditor/05-rules-permissions-notifications.md](docs/design/05-auditor/05-rules-permissions-notifications.md) | Rule checks, permissions, notices, reports, and audit | 2026-11-18 |
| [05-auditor/06-edge-case-handling.md](docs/design/05-auditor/06-edge-case-handling.md) | Failure paths and recovery for each workflow | 2026-11-18 |
| [05-auditor/open-questions.md](docs/design/05-auditor/open-questions.md) | Design questions that still need an answer | 2026-11-18 |

## 4. Counts

| Role | Screens | Forms | Workflows | Decisions | Open questions |
| --- | --- | --- | --- | --- | --- |
| Admin | 24 | 17 | 4 | 3 | 0 |
| OJT Adviser | 11 | 4 | 3 | 3 | 0 |
| Student | 14 | 6 | 2 | 2 | 0 |
| Employer | 18 | 14 | 4 | 3 | 0 |
| Company Auditor | 5 | 3 | 1 | 2 | 0 |
| Shared | - | - | - | 18 | 0 |
| **Total** | **72** | **44** | **14** | **31** | **0** |

## 5. Recent activity

| Date | Decision | Summary |
| --- | --- | --- |
| 2026-11-18 | [ADV-DD-002](docs/design/shared/design-decisions.md#adv-dd-002-the-evaluation-comment) | The evaluation comment is optional. |
| 2026-11-18 | [ADV-DD-003](docs/design/shared/design-decisions.md#adv-dd-003-the-workload-export) | The adviser exports the workload report. |
| 2026-11-18 | [STU-DD-001](docs/design/shared/design-decisions.md#stu-dd-001-the-own-transcript-export) | No student export in the first release. |
| 2026-11-18 | [STU-DD-002](docs/design/shared/design-decisions.md#stu-dd-002-the-consent-text) | One consent line at apply. |
| 2026-11-18 | [EMP-DD-001](docs/design/shared/design-decisions.md#emp-dd-001-the-posting-close-with-open-work) | A close keeps the open work. |
| 2026-11-18 | [EMP-DD-002](docs/design/shared/design-decisions.md#emp-dd-002-the-applicant-fields) | The employer reads the name, program, and year. |
| 2026-11-18 | [EMP-DD-003](docs/design/shared/design-decisions.md#emp-dd-003-the-supervisor-edit) | The supervisor name can change. |
| 2026-11-18 | [AUD-DD-001](docs/design/shared/design-decisions.md#aud-dd-001-the-decision-reason) | An approve and a reject need a reason. |
| 2026-11-18 | [AUD-DD-002](docs/design/shared/design-decisions.md#aud-dd-002-the-compliance-report-export) | The auditor exports the compliance report. |
| 2026-11-18 | [SYS-DD-018](docs/design/shared/design-decisions.md#sys-dd-018-the-design-readiness-check) | The design is complete. 78 of 78 stories trace. |

## 6. Alerts

- Untraced user stories: none. All 78 stories trace to at least one design item. See [traceability-matrix.md](docs/design/shared/traceability-matrix.md).
- Plan change requests: PCR-001 and PCR-002 are Confirmed. None is open. See [plan-change-requests.md](docs/design/shared/plan-change-requests.md).
- Conflicts between role designs: none. See [integration-review.md](docs/design/shared/integration-review.md).
- Open choices: none.
- The design is complete on 2026-11-18.

