---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Domain model

Logical ownership and cardinality guide future migrations. This document does not prescribe table names.

## Role migration

| Legacy value | Target value | Display name | Intended route |
| --- | --- | --- | --- |
| student | student | Student | /student |
| employer | company_representative | Company Representative | /company-representative |
| company_manager | auditor | Company Auditor | /auditor |
| adviser | adviser | OJT Adviser | /adviser |
| admin | admin | Admin | /admin |

Move /sign-up/employer to /sign-up/company-representative. Resolve school reviewers separately from company members. Verify existing account ownership, historical actor references, invitation roles, permissions, session claims, route links, emails, tests and seed data. Preserve IDs and business history. Investigate ambiguous rows before assigning privileges. See [delivery sequence](IMPLEMENTATION_ROADMAP.md).

## Relationships

| Record | Identity and ownership |
| --- | --- |
| Account | One role per account. Separate access status from enrollment, assignment and verification. |
| Program and curriculum | One OJT course per program per curriculum. A term belongs to an academic year and identifies First Semester, Second Semester or Mid Year. |
| Academic configuration | Version the offering by cohort and term. Preserve the Admin default, justified override, threshold, applicable cap and finalized values. |
| Enrollment | Link student, term, program, year and required section. Preserve prior enrollments and the original OJT enrollment on continuation. |
| Adviser assignment | At most one active owner for a program and term. A single Adviser may own many programs. Section selection filters views. Adding a section inherits the owner. |
| Placement responsibility | Track accountable Adviser and history separately for unfinished work. Preserve the original owner across terms unless explicitly reassigned. |
| Company | Multiple branches and contacts, at most one active representative. A representative serves only one company. Unrepresented external hosts and vacancies are valid. |
| Verification request | One active Auditor claimant per request. Preserve evidence versions and reviewer decisions. Company eligibility and school MOA coverage are independent. |
| Posting and application | One posting may contain multiple branches, each with its own target. One ongoing application per student and posting. Retain each interview and offer version. |
| Placement | One confirmed ongoing placement per student. Preserve internal or external origin permanently. An accepted offer or student-confirmed external request creates it. |
| Academic evidence | Link signed WAR versions, approvals, overtime coverage, PEF, physical certificate receipt and Narrative to placement. Each verified interval contributes once. |
| Delivery and audit | Separate event, authorized recipient, delivery attempts and final outcome. Preserve actor and time on changes and restrict sensitive contents. |

A workplace supervisor is a physical signatory. Company contact details do not create an account. See [access rules](ROLE_PERMISSIONS.md).
