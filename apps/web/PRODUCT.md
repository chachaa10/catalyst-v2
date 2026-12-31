---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

La Concepcion College students choosing an internship or OJT placement. They use the student portal to find relevant postings, compare options, prepare requirements, and apply.

## Product Purpose

Catalyst is the single-school internship and OJT portal for La Concepcion College. It connects students with verified companies and internship postings while keeping school eligibility, documents, applications, and placement records in one system. On Explore internships, success means students can quickly find relevant internships, understand why a posting fits, inspect requirements, and move toward applying.

## Positioning

One school-owned workflow joins verified company recruitment, student discovery, academic eligibility, and placement records. Recommendations use the student's program, skills, and preferred location with plain-language reasons. The school rechecks eligibility at submission.

## Operating Context

Students access the portal on web at `/student/postings`. The page offers Recommended, All internships, and Companies views. It supports search by title, company, skills, or description; filters for municipality, program, skills, industry, allowance classification, closing period, expected start, and eligibility; sorting; pagination; saved searches; and bookmarks. Results open in a split view on desktop and a dedicated detail page on mobile. Posting detail explains match reasons, locations, schedules, deadlines, eligibility restrictions, duties, qualifications, skills, company information, and required documents. Students can open the full detail page or apply.

## Capabilities and Constraints

- Preserve all existing routes, tabs, filters, saved searches, bookmarks, detail content, and application flows.
- Preserve the existing student application shell: sidebar, top bar, and surrounding navigation stay in place.
- The visual world inside the page is open to replacement for this redesign.
- Show eligibility restrictions before the application form and link to recovery actions when available.
- Preserve search, filter, sort, page, tab, and selected posting state in the URL.
- Desktop uses results on the left and selected posting on the right. Mobile uses a dedicated detail page.
- Use synthetic or seeded data for prototypes. Do not present invented claims, metrics, or testimonials as real.

## Brand Commitments

Catalyst is the La Concepcion College internship and OJT portal. Keep the existing student app shell and product terminology for students, internships, companies, OJT, and applications.

The Explore internships surface follows the category standard for student-facing job discovery. Its craft bar is set by LinkedIn Jobs, Indeed, and Wellfound: clear scanning, disciplined filters, strong selected-state hierarchy, and calm, precise action areas. Keep the familiar split-view conventions and make their execution exceptional.

## Evidence on Hand

- Product and workflow specification: `docs/plans/student-portal.md`
- Student portal concept: `docs/plans/student-portal-wbs.md`
- Cross-portal workflows: `docs/plans/cross-portal-workflows.md`
- Domain glossary: `GLOSSARY.md`
- Current route and presentation code: `apps/web/src/lib/features/student/recruitment/discovery/`
- Local dev sign-in for browser checks: `docs/agents/dev-login.md`

## Product Principles

- Relevance first: help students see why an internship matches before reading everything.
- Concrete truth: show the posting's real locations, schedule, allowance context, closing window, and requirements without marketing filler.
- Calm comparison: keep search context available while students inspect options.
- Honest restrictions: explain eligibility blocks and recovery actions plainly.
- One clear next step: make bookmarking, opening details, and applying easy to find.

## Accessibility & Inclusion

The existing student portal supports keyboard navigation, visible focus, semantic controls, responsive layouts, and reduced-motion behavior. Preserve these standards in the redesign.
