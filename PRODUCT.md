# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The portal serves five roles at La Concepcion College. All five roles carry equal weight in the first release. A role is not a stub for another role.

- **Student**: a college student who looks for an internship and completes OJT. The student can use a posting or find a company outside Catalyst.
- **Employer**: an approved company representative who publishes postings, reviews applications, and makes offers. The supervisor signs WARs and the PEF in the school process.
- **Company Auditor**: a school user who decides separate Review Requests for companies and Employer representatives.
- **OJT Adviser**: a faculty user who shares instructions and templates, checks initial folders, records signed WAR hours, and decides finished Narrative Reports.
- **Admin**: a school user who manages terms, rosters, staff access, and assignments. The Admin sees aggregate OJT totals but does not decide student OJT work.

A user holds one role (ADR-009). A person with two roles needs two accounts.

The pilot covers 500 students and 100 companies. Desktop and mobile get equal care for every role. A student on a phone can complete the same task as staff on a desktop.

## Product Purpose

The portal gives each role one place to complete its OJT work. It connects templates, drafts, signed evidence, recorded hours, and the next action. It does not replace school signatures, seals, or paper copies.

Success means a student and adviser can trace an OJT decision to the documents that support it. The adviser records each signed WAR total once. The student sees the next step without asking the school for a separate update.

## Positioning

Catalyst connects recruitment and school OJT in one portal. Both placement routes use the same adviser clearance and completion process. An offer does not give clearance to start.

## Operating Context

Students and staff use the portal on the school network. The p95 page load stays under 2 seconds. The system stays available during school hours at 99.5 percent uptime.

The school uses paper forms, spreadsheets, and email today. Each group keeps its own copy.

LCC runs one institution, 14 programs, and the `OJT1` and `OJT2` practicum courses. A section holds the program and the term. A section holds many section courses. Each section course holds one practicum course and one adviser. A student enrolls in one section course.

LCC must confirm the official form versions and hours targets for programs other than BSIS before those programs use Catalyst.

## Capabilities and Constraints

Use the [LCC OJT workflow](docs/shared/lcc-ojt-workflow.md) for the current scope and the [architecture](docs/architecture.md) for module ownership.

- Verify companies and their representatives separately before they recruit. An outside host does not need an account or an Auditor decision.
- Connect postings, applications, offers, and adviser clearance. Keep paper signatures and seals in the school process.
- Keep journal notes and WAR drafts private to the student. Count recorded hours from signed WARs only. Keep earlier files and decisions when the student corrects a report.
- Open the PEF at the confirmed program hours target. OJT completes when the adviser accepts the finished Narrative Report.
- Give the Admin school setup, aggregate reporting, and access recovery. Do not give the Admin routine access to OJT files or decisions.
- Record state changes with their audit rows. Check access for each private file download. Keep Terms acceptance separate from consent.
- Use English and support WCAG 2.1 AA. Use the institution time zone in the UI. Store hours as integer minutes.

The first release does not add accreditation, daily time approval, weekly deadlines, a second evaluation, grade computation, chat, or AI features. See [parked work](docs/shared/parked-for-later.md).

The UI uses the terms in the [glossary](docs/shared/glossary.md).

## Brand Commitments

- Product display name: Catalyst Internship Portal - La Concepcion College.
- The product mark is `public/catalyst-logo.png`. The dark-ground variant is `public/catalyst-logo-dark.png`. The original file is `public/catalyst-logo-orig.png`.
- The mark shows a navy arc, a blue figure, a briefcase, and an amber star. Do not redraw it, recolor it, or crop it.
- The institution has official LCC marks and colors. These files are not in the repository. The palette uses the LCC blue from the school brand. Future work uses a text name until the school supplies the official LCC marks. Do not present a placeholder as official.

## Evidence on Hand

- [Documentation index](docs/README.md): current roles, workflows, and shared rules.
- [LCC OJT coverage check](docs/shared/lcc-ojt-coverage.md): both placement routes and common corrections.
- [Permissions matrix](docs/design/shared/permissions-matrix.md): role access and record scope.
- [WAR design](docs/uiux/shared/war-workflow.md): student and adviser tasks and the sample prototype.
- [UI system](docs/ui-system.md): components, tokens, and form rules.
- [Identity slice](packages/core/src/modules/identity/README.md): reference for code structure.
- [Campus photo](apps/web/static/lcc-campus.jpg): the campus facade.

The repository holds no real testimonials, customers, benchmarks, or photos of students. The pilot has no measured data yet. Future work must not invent proof.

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
- Body text stays at 16px or more. Long staff sessions drive the type scale.
