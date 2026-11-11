# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The portal serves five roles at La Concepcion College. The pilot covers 500 students and 100 companies.

- **Student**: third-year or fourth-year college student. The student finds a posting, applies, logs hours, and completes the placement.
- **Employer**: a person with an active company membership. The employer posts openings, reviews applicants, approves hours, and evaluates the student.
- **Company auditor**: an institution or program user. The auditor verifies a company and its MOA for a program and a term.
- **OJT adviser**: a faculty user assigned to a section course. The adviser monitors section courses, approves weekly reports, and confirms completion.
- **Admin**: a global user. The admin manages accounts, terms, sections, section courses, permissions, reports, overrides, and the audit trail.

A user holds one role (ADR-009). A person with two roles needs two accounts.

The pilot gives desktop and mobile equal priority for every role. A student on a phone can complete the same task as staff on a desktop.

## Product Purpose

The portal gives each role one place to complete its OJT work. It replaces paper forms, spreadsheets, and email copies that do not agree.

Success means one record for each company, accreditation, posting, application, placement, time entry, evaluation, and decision. The school can show one audit trail for each decision.

## Positioning

The portal is the working record for one institution. It covers the full OJT lifecycle for five roles in one system. It connects company accreditation, the MOA, postings, applications, placements, hours, evaluations, completion, reports, and audit.

The product mechanism is one shared record across five roles and the full lifecycle. A job board alone stops at the application. A grade system alone stops at the score. Neither one carries the accreditation, placement, and audit chain.

## Operating Context

Students and staff use the portal on the school network. The p95 page load stays under 2 seconds. The system stays available during school hours at 99.5 percent uptime.

The school uses paper forms, spreadsheets, and email today. Each group keeps its own copy.

LCC runs one institution, 14 programs, and the `OJT1` and `OJT2` practicum courses. A section holds the program and the term. A section holds many section courses. Each section course holds one practicum course and one adviser. A student enrolls in one section course.

The OJT manual is not available. It is the source for the hour rules and the document list. Future work must not invent those rules.

## Capabilities and Constraints

The first release includes:

- Company profile, membership, documents, and MOA.
- Accreditation case and decision.
- Internship postings, applications, interviews, and offers.
- Placements, time entries, weekly reports with revisions, evaluations, completion, and the completion form.
- Five reports and the audit console.
- Email notifications.
- Privacy notice, consent, and data subject requests.
- Admin account, term, section, section course, permission, override, report, and audit work.
- Company suspension and reinstatement.
- Student import.
- English only. WCAG 2.1 AA. Modern browsers.
- PDF, JPG, and PNG uploads up to 10 MB.
- UTC storage. The UI shows the institution time zone. Minutes stay integers.

The first release excludes:

- Official grade computation.
- Payroll and accounting.
- A learning management system.
- Chat.
- A mobile app.
- A company-branded portal.
- AI features.
- In-app notifications.
- Multi-institution tenancy. The schema keeps `institution_id` for a later split.
- Advanced analytics beyond the five reports.
- Journal entries.

Durable constraints and open facts:

- One deployable and one database.
- One institution: La Concepcion College.
- One role per account (ADR-009).
- The code holds the program and course lists. A change needs a code release.
- The initial student password is `<studentid>lcc`. The school accepted the risk. The system does not force a change.
- The employer opens the accreditation case. The auditor decides.
- The MOA lasts one academic year. Accreditation lasts one academic term.
- The admin edits the permission matrix. The five role names do not change.
- A state change and its audit row share one transaction.
- Two named admin accounts use a one-time CLI bootstrap. The system does not use a shared role account.
- The first release uses password sign-in only. MFA comes later.
- Only one term is active at a time.
- The admin can suspend a company with a reason.
- A placement keeps the adviser of record. A later section course adviser change does not move existing placements.
- A late weekly report creates a new revision. The old report becomes superseded.
- The OJT manual is missing.
- The first admin needs the CLI bootstrap. No bootstrap code exists yet.

The UI uses the terms in `docs/domain-glossary.md`. Key terms are OJT, posting, application, offer, placement, time entry, weekly report, evaluation, completion, completion form, accreditation, and MOA.

## Brand Commitments

- Product display name: Catalyst Internship Portal - La Concepcion College.
- The institution has official LCC marks and colors. The files are not in the repository yet.
- Future work uses a placeholder until the school supplies the assets. Do not present the placeholder as official.

## Evidence on Hand

- `docs/planning.md`: problem, goals, metrics, stakeholders, scope, risks, and phases.
- `docs/requirements.md`: roles, functional and non-functional requirements, data model, and state machines.
- `docs/role-matrix.md`: permissions and data scope for the five roles.
- `docs/domain-glossary.md`: shared terms for the internship domain.
- `docs/decisions.md`: architecture decision records.
- `docs/admin-pages.md`: admin route map, page anatomy, and states.
- `docs/database.dbml`: entity relationship diagram.
- `packages/core/src/modules/identity/README.md`: reference vertical slice.
- `docs/progress.md` and `docs/handoff.md`: current state and next steps.

The repository holds no real testimonials, customers, benchmarks, logos, or photos. It holds a generic favicon only. The pilot has no measured data yet. Future work must not invent proof.

## Product Principles

1. One record wins. Each fact has one owner and one place.
2. The next step is visible. Each role sees the work that waits for it.
3. Evidence travels with the decision. Each state change keeps its actor, reason, and time.
4. Deny by default. The server enforces access. The UI only hides a control.
5. Mobile and desktop get equal care. Every role completes every task on either device.

## Accessibility & Inclusion

- WCAG 2.1 AA is a Must requirement (NFR-004).
- The UI uses English only (NFR-006).
- The UI supports the last two versions of Chrome, Edge, Firefox, and Safari (NFR-005).
- The page load stays under 2 seconds on the school network (NFR-001). This target matters for users on slower connections and older devices.
