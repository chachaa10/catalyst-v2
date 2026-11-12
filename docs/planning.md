# Planning

## Purpose

This document records the planning phase for the La Concepcion College OJT portal. It states the problem, the goals, the scope, the stakeholders, the assumptions, the risks, and the delivery phases. Read [Requirements](requirements.md) for the functional and non-functional requirements. Read [Architecture](architecture.md) for the system shape.

## Problem

Third-year and fourth-year students at La Concepcion College need on-the-job training. The school uses paper forms, spreadsheets, and email to manage the process. Each group keeps its own copy. The copies do not agree.

The main gaps are:

- Students do not know which companies accept their program.
- Students lose track of hours and documents.
- Employers repeat document checks for each posting.
- Advisers reconcile hours and reports by hand.
- Auditors cannot see one case view.
- The admin cannot see one source of truth.
- The school cannot show one audit trail for decisions.

## Goals

The portal serves one goal. Give each role one place to complete its OJT work.

The specific goals are:

- One company record for each employer.
- One accreditation for each company, program, and term.
- One posting and application flow.
- One placement record for each student.
- One time entry and weekly report flow.
- One evaluation and completion record.
- One audit trail for each decision.
- One report set for each role.

## Success metrics

| Metric | Target |
| --- | --- |
| Active placements with an adviser and a supervisor | 100% |
| Published postings with a valid accreditation and MOA | 100% |
| Completed placements with two evaluations and a completion form | 100% |
| Time entries with an employer decision | 100% |
| Weekly reports with an adviser decision | 100% |
| Admin overrides with a reason in the audit log | 100% |
| Student accounts that change the initial password within 7 days | 90% |
| Admin accounts that change the first password within 24 hours | 100% |
| Page load on the school network | Under 2 seconds |
| Uptime during school hours | 99.5% |
| Pilot size | 500 students and 100 companies |

The password metric is a warning. The system does not force a change. The school can review the metric each term.

## Stakeholders

| Role | Main goal | Main pain | Success sign |
| --- | --- | --- | --- |
| Student | Find a placement and finish the hours | Lost documents and unclear status | One dashboard shows the next step |
| Employer | Fill slots and supervise students | Repeated document checks | One company record and one posting flow |
| Adviser | Monitor many section courses and approve hours | Manual reconciliation | One weekly report queue |
| Auditor | Verify companies and MOAs | No case view | One case record with evidence |
| Admin | Manage accounts and policy | No source of truth | One global view and audit trail |
| School | Keep official records and comply with the law | Fragmented records | One export and one retention rule |

## Scope

### In scope

- Account creation for students, advisers, and auditors.
- Two named admin accounts with a one-time CLI bootstrap.
- Employer self-registration.
- One role per account.
- Company profile, membership, documents, and MOA.
- Accreditation case and decision.
- Internship postings.
- Applications, interviews, and offers.
- Placements with an adviser of record.
- Sections, section courses, and course enrollment.
- Time entries and weekly reports with revisions.
- Company suspension.
- Evaluations.
- Completion and the completion form.
- Five reports and the audit console.
- Email notifications.
- Privacy notice, consent, and data subject requests.
- Accessibility and responsive web.

### Out of scope

- Official grade computation.
- Payroll and accounting.
- A learning management system.
- Chat.
- A mobile app.
- A company-branded portal.
- AI features.
- In-app notifications in the first release.
- MFA in the first release. A later release adds it.
- A shared role account.
- Multi-institution tenancy. Keep `institution_id` for a future split.
- Advanced analytics beyond the five reports.

## Assumptions

- One institution: La Concepcion College.
- One role per account. A person with two roles needs two accounts.
- The code holds the program list. The first list holds 14 programs.
- The code holds the practicum course list for the first release.
- The first release has two named admins. A one-time CLI bootstrap creates them. Each admin changes the first password.
- The admin creates terms, sections, and section courses before the student import. A section holds many section courses. Each section course holds one adviser. The admin assigns one adviser to each section course. The admin manages student, auditor, and adviser accounts through separate interfaces.
- A section holds many section courses. A section course holds many students. An adviser can hold many section courses.
- Only one term is active at a time.
- A placement keeps its adviser of record. A later section course adviser change does not move existing placements.
- The admin can suspend a company with a reason. A suspended company cannot publish a posting or receive an application.
- The employer opens the accreditation case. The auditor decides.
- The MOA lasts one academic year. Accreditation lasts one academic term.
- The student initial password is `<studentid>lcc`. The system does not force a student change.
- A new password needs at least 8 characters, one number, and one symbol.
- The school keeps the official records. The platform exports a completion form.
- The OJT manual is the source for the hour rules. The manual is not available yet.

## Constraints

- The stack is SvelteKit, TypeScript, Effect, Prisma, PostgreSQL, and Better Auth.
- The system is one deployable and one database.
- The UI is a responsive web app. It supports modern browsers.
- The UI uses English only.
- The UI meets WCAG 2.1 AA.
- The first release supports 500 students and 100 companies.
- The planning phase changes docs only.
- The docs use ASD-STE100 style.

## Risks

| Risk | Impact | Likelihood | Mitigation | Owner |
| --- | --- | --- | --- | --- |
| The OJT manual is missing | The hour rules and the document list may change | High | Get the manual before build | Admin |
| The student initial password is public and the system does not force a change | Account takeover | High | Add a first-login warning and an admin reset. Measure the change rate | Security owner |
| One role per account | A person with two roles needs two accounts | Medium | Document the rule. Deactivate the account and create a new account | Admin |
| MFA is missing in the first release | An admin account takeover | Medium | Use strong passwords, a 30-minute session, rate limits, and audit. Add MFA later | Security owner |
| The bootstrap environment holds the first admin password | A credential leak | Low | Read the values once. Force a change. Remove the values | Security owner |
| The section course adviser changes after a placement starts | The wrong adviser sees a placement | Medium | Store the adviser of record on the placement | Admin |
| The program list is fixed in code | A new program needs a code change | Medium | Review the list each term | Admin |
| Company documents are paper or PDF | The audit trail may be incomplete | Medium | Require an upload for each document | Auditor |
| Employers approve hours late | Students lose hours | Medium | Send reminders. Show a pending queue | Employer |
| Advisers approve reports late | Completion delays | Medium | Send reminders. Show a pending queue | Adviser |
| Student data goes to employers | Privacy harm | High | Use consent, scoped access, and retention | Admin |
| One institution but a future split | A schema change later | Low | Keep `institution_id` | Architect |
| Email delivery fails | A user misses a decision | Low | Use a reputable provider. Show the status in the app | Admin |

## Delivery phases

The project sets no deadline. The phase order follows dependency, not date.

1. Foundation and identity. Done.
2. Academics, students, organizations, and the admin bootstrap. Next.
3. Documents and verification.
4. Internships and applications.
5. Placements, time, evaluations, and completion.
6. Reports, audit, and notifications.
7. Hardening: privacy, retention, load, and accessibility.

Each phase ships one role journey. The first pilot covers third-year and fourth-year students.

## Governance

- A design choice goes to [Decisions](decisions.md).
- A domain term goes to [Domain glossary](domain-glossary.md).
- An access rule goes to [Role matrix](role-matrix.md).
- A status change goes to [Progress](progress.md).
- A session note goes to [Handoff](handoff.md).
- A requirement change goes to [Requirements](requirements.md).

## Open questions

- The OJT manual is missing. It may change the hour rules and the document list.
- The school reviews this draft. The review may change the scope or the acceptance criteria.
- The school confirms the section and course model. The number of courses in a section can change.
- The school sets the MFA release date.

## Accepted risk

- The student initial password is public by design. A later release should force a change.
- The bootstrap sets one initial password for the two admin accounts. A later release can replace the bootstrap with a one-time link.

## Review points

- The code holds the program and practicum course lists. The school can review this choice each term.
- The employer opens the accreditation case. The school can review this choice after the pilot.
- The term uses planned, active, and closed states. The school can review the state names.
- The first release uses email only. The school can add in-app messages later.
- The first release uses no journal. The school can add it later.
- The first release uses no official grade. The school keeps the grade in the school system.
- The first release uses two named admins and password sign-in only. MFA comes later.
- One term is active at a time.
- The section holds many section courses. The section course holds the adviser.
- A placement keeps its adviser of record.
- The admin can suspend a company with a reason.

## Definition of done

- The team agrees on the problem, goals, scope, stakeholders, assumptions, risks, and phases.
- The requirements doc covers each role and each core flow.
- The glossary, role matrix, and decisions agree with the requirements.
- Each open question has an owner.
- The user approves the docs.
