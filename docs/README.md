# Documentation

Read this index before you change the architecture or a module boundary.

## 1. Current documents

| Document | Purpose |
| --- | --- |
| [Architecture](architecture.md) | System shape, module map, layer rules, and core flows |
| [Coding standards](../CODING_STANDARDS.md) | Review rules that lints cannot enforce |
| [Data path policies](data-path-policies.md) | Freshness and outcome policy for every read and mutation outside forms |
| [Web data inventory](web-data-inventory.md) | Fetch and mutation inventory for the web app |
| [UI system](ui-system.md) | Components, form patterns, and theme tokens |
| [LCC OJT workflow](shared/lcc-ojt-workflow.md) | Current release scope, school workflow, and benefits to check |
| [LCC OJT coverage check](shared/lcc-ojt-coverage.md) | Both placement routes, correction cases, and pilot inputs |
| [LCC OJT template review](shared/lcc-ojt-template-review.md) | School form fields, signatures, and items for LCC to confirm |
| [Weekly Accomplishment Report design](uiux/shared/war-workflow.md) | Student and adviser design with a sample prototype |
| [Shared overview](shared/overview-and-scope.md) | Product scope and the shared rules |
| [Business rules](shared/business-rules.md) | The rule index |
| [Glossary](shared/glossary.md) | The domain terms |
| [Cross-role dependencies](shared/cross-role-dependencies.md) | The links between the roles |
| [Privacy and Terms and Conditions](shared/privacy-and-terms.md) | Release checks for personal data and the draft Terms |
| [Design overview](design/shared/architecture-overview.md) | Earlier system design for reference |
| [Data model](design/shared/data-model.md) | Earlier record design for reference, not a schema plan |
| [Permissions matrix](design/shared/permissions-matrix.md) | The role, resource, and action table |
| [Design decisions](design/shared/design-decisions.md) | The system decisions |
| [UI/UX principles](uiux/shared/design-principles.md) | The interface principles |
| [Admin](01-admin/01-overview-and-permissions.md) | Admin role, stories, workflows, data, and decisions |
| [OJT Adviser](02-ojt-adviser/01-overview-and-permissions.md) | Adviser role, stories, workflows, data, and decisions |
| [Student](03-student/01-overview-and-permissions.md) | Student role, stories, workflows, data, and decisions |
| [Employer](04-employer/01-overview-and-permissions.md) | Employer role, stories, workflows, data, and decisions |
| [Auditor](05-auditor/01-overview-and-permissions.md) | Auditor role, stories, workflows, data, and decisions |
| [Domain notes](agents/domain.md) | The domain document rules |
| [Dev sign in](agents/dev-login.md) | The seed account for the local app |
| [Toolchain](agents/toolchain.md) | The TypeScript 6 and 7 split in the web app |
| [Issue tracker](agents/issue-tracker.md) | The GitHub issue workflow |
| [Triage labels](agents/triage-labels.md) | The label mapping |

## 2. First-release guidance

Start with the [LCC OJT workflow](shared/lcc-ojt-workflow.md) and [confirmed decisions](design/shared/design-decisions.md#sys-dd-025-lcc-ojt-baseline). Use the role workflows for detailed behavior and the [permissions matrix](design/shared/permissions-matrix.md) for access. Use the [coverage check](shared/lcc-ojt-coverage.md) to review both placement routes and common problems.

| Role | Current workflow | Earlier design details to set aside |
| --- | --- | --- |
| Student | [Student workflows](03-student/03-workflows-and-status-flows.md) and [status design](design/03-student/04-workflow-and-status-design.md) | Cover letters, conditional offers, and daily hours approval |
| Employer | [Employer workflows](04-employer/03-workflows-and-status-flows.md) | Admin membership approval, MOA publication checks, and student OJT reviews |
| Company Auditor | [Company Auditor workflows](05-auditor/03-workflows-and-status-flows.md) | Program and term accreditation, MOA clearance, and review timers |
| OJT Adviser | [OJT Adviser workflows](02-ojt-adviser/03-workflows-and-status-flows.md) and [current screen summary](uiux/02-ojt-adviser/02-screen-layouts.md) | Employer comments on WARs, adviser timers, and a separate adviser evaluation |
| Admin | [Admin workflows](01-admin/03-workflows-and-status-flows.md) | Recruitment approvals, individual OJT reports, and overrides of adviser decisions |

Other role design and UI files describe earlier plans. Reuse layout and interaction patterns only where they match the current workflows. Do not use older screen IDs, status tables, notifications, or data fields as implementation instructions without checking the current workflow.

Keep [school inputs for the pilot](shared/lcc-ojt-template-review.md#3-items-for-lcc-to-confirm-before-the-pilot) separate from confirmed rules. These inputs include official forms and paper steps. Confirm hours targets for programs other than BSIS before those programs use Catalyst.

## 3. Rules

- Read this index and the relevant document before you code.
- Read [architecture.md](architecture.md) before you change a module boundary.
- Link with file paths. Do not use line numbers.
- Do not paste large code blocks. Link to the source file.
- Do not put secrets or real personal data in a document.
- Add a decision to [design-decisions.md](design/shared/design-decisions.md) when a design choice affects more than one module.
- Use the [glossary](shared/glossary.md) terms.
- Update the role decision log when a role rule changes.

## 4. Archive

The old planning set sits in [_archive](_archive/README.md). It is history. Use section 2 to find current release guidance.
