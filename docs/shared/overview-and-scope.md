# Overview and Scope

Role: shared (all roles)
Last updated: 2026-11-25
Status: Draft

## 1. Problem and purpose

The school runs the on-the-job training on paper forms, spreadsheets, and email.

Each group keeps a copy, and the copies do not agree.

The portal gives the five roles one record from internship search to school-confirmed OJT completion. The [LCC OJT workflow](lcc-ojt-workflow.md) governs the current release.

## 2. Who uses the system

| Role | Scope | Main work |
| --- | --- | --- |
| Admin | School setup and staff access | Academic records, staff accounts, operations, audit |
| OJT Adviser | Assigned students | Orientation, templates, initial folders, WARs, hours, and final report decisions |
| Student | Own records | Search, apply, submit documents, keep a journal, and finish the Narrative Report |
| Employer | Own company | Postings, applications, offers, acceptance, and supervisor hand-offs |
| Company Auditor | Company and representative review requests | Company registration and representative authority decisions |

## 3. Scope: included

- One institution, five roles, one working record.
- Company registration and Employer representative reviews for portal recruitment.
- Postings, applications, interviews, and offers. Students can also find a company outside Catalyst.
- One adviser folder check before OJT for both routes.
- Orientation, school templates, a private journal, WAR drafts, signed WAR uploads, and adviser-recorded hours.
- PEF download after the hours target, student-prepared Ledger, and final Narrative Report upload and review.
- Announcements from the adviser.
- Five reports, the audit trail, and the archive.
- Email notices.
- [Privacy Notice and Terms and Conditions](privacy-and-terms.md). Data Privacy Act compliance applies to all five roles and is a condition for release.

## 4. Scope: excluded

| Item | Reason | Where it is tracked |
| --- | --- | --- |
| Official grade | The school system keeps the grade | [parked-for-later.md](parked-for-later.md) |
| Separate accreditation, daily time approval, and a second evaluation | LCC uses the adviser folder check, signed WARs, and one PEF | [LCC OJT workflow](lcc-ojt-workflow.md#7-release-boundaries) |
| MFA | A later release | [parked-for-later.md](parked-for-later.md) |
| In-app inbox | The portal holds the announcement board only | [parked-for-later.md](parked-for-later.md) |
| Program and course editing | The code holds the lists | [parked-for-later.md](parked-for-later.md) |
| Multi-institution use | One school in the first release | [parked-for-later.md](parked-for-later.md) |
| Mobile app, chat, AI, payroll, LMS | Out of scope | [parked-for-later.md](parked-for-later.md) |

## 5. Success measures

| Measure | Target |
| --- | --- |
| Admin decision clock | Two school days |
| Adviser review | Show which step needs review and who acts next. No timer. |
| Auditor decision | One named decision owner and a reason. No review timer. |
| Employer answer clock | Five school days |
| Student journey | Fewer returned folders, less WAR preparation time, and fewer questions about hours |
| Pilot size | 500 students and 100 companies |
| Page load | Under 2 seconds on the school network |

The clocks pause on weekends, holidays, and term breaks (BR-031).

## 6. Delivery order and release boundary

One release carries the five role journeys.

The order follows the dependency: setup, then company, then posting, then placement, then records.

## 7. Constraints that apply to all roles

- One role for each account (BR-003).
- One active term (BR-019).
- One active company membership for each employer (BR-021).
- Email only for notices (BR-102).
- UTC storage, and the school time zone on the screen.
- English only.

## 8. Non-functional needs shared by all roles

- WCAG 2.1 AA.
- The last two versions of the main browsers.
- A phone for the student work, and a desktop for bulk work.
- A daily backup with a quarterly restore test.

## 9. Access model and permission names

The server checks the permission for each action.

The permission list holds fixed resource and action names (BR-006).

A role holds the actions that its role file lists in the see, create, edit, and approve sections.

| Resource | Actions |
| --- | --- |
| account | read, create, update, deactivate |
| permission | read, update |
| invitation | create |
| term | read, create, update, state |
| section | read, create, update |
| section_course | read, create, update |
| student | read, create, import, update |
| enrollment | read, update |
| company | read, create, update, decide, suspend, reinstate |
| membership | read, create, decide |
| company_document | upload, read, decide |
| moa | upload, read, decide |
| case | read, create, assign, decide, reopen |
| accreditation | read |
| posting | read, create, update, publish, close, reopen |
| application | read, create, withdraw, review |
| interview | read, create |
| offer | read, create, respond, withdraw |
| placement | read, end, move |
| time_entry | read, create, update, decide |
| weekly_report | read, create, decide, comment |
| evaluation | read, create, reopen |
| completion | read, confirm, override |
| announcement | read, create, update, delete |
| document | read, download |
| report | read, export |
| audit | read |
| archive | read |
| data_request | create, read, decide |

## 10. Reports and export

| Report | Columns |
| --- | --- |
| Student progress | Student ID, name, program, section course, company, start, end, approved hours, course hours, remaining hours, evaluation summary, completion status |
| Company engagement | Company, accreditation status, MOA end date, active postings, applications, offers, placements, completed students |
| Adviser workload | Adviser, section course, students, pending reports, oldest pending report, pending evaluations, completed placements |
| Accreditation and compliance | Company, program, term, case status, assigned auditor, MOA end date, accreditation end date, posting count |
| Admin global | Counts by program, term, company status, and placement status, a completion rate, and the open overrides |

Each report exports to CSV with the current filter.

## 11. Open questions

None.

## 12. Source and confirmation

Every item in this file links to a decision or a business rule.

The five role files hold the detail.

The archive sits in `docs/_archive/` and holds no authority.
