# Overview and Scope

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

## 1. Problem and purpose

The school runs the on-the-job training on paper forms, spreadsheets, and email.

Each group keeps a copy, and the copies do not agree.

The portal gives the five roles one working record for the whole journey.

## 2. Who uses the system

| Role | Scope | Main work |
| --- | --- | --- |
| Admin | All records | Setup, accounts, terms, companies, overrides, reports, audit |
| OJT Adviser | The assigned section courses | Weekly report decisions, evaluation, completion |
| Student | Own records | Search, apply, hours, report, request |
| Employer | Own company | Company record, postings, applications, hours, evaluation |
| Company Auditor | Assigned cases | Case review and decision |

## 3. Scope: included

- One institution, five roles, one working record.
- Company registration, evidence, and accreditation.
- Postings, applications, interviews, and offers.
- Placements, time entries, weekly reports, evaluations, and completion.
- Announcements from the adviser.
- Five reports, the audit trail, and the archive.
- Email notices.

## 4. Scope: excluded

| Item | Reason | Where it is tracked |
| --- | --- | --- |
| Official grade | The school system keeps the grade | [parked-for-later.md](parked-for-later.md) |
| Journal entry | Out of the first release | [parked-for-later.md](parked-for-later.md) |
| MFA | A later release | [parked-for-later.md](parked-for-later.md) |
| In-app inbox | The portal holds the announcement board only | [parked-for-later.md](parked-for-later.md) |
| Program and course editing | The code holds the lists | [parked-for-later.md](parked-for-later.md) |
| Multi-institution use | One school in the first release | [parked-for-later.md](parked-for-later.md) |
| Mobile app, chat, AI, payroll, LMS | Out of scope | [parked-for-later.md](parked-for-later.md) |

## 5. Success measures

| Measure | Target |
| --- | --- |
| Admin decision clock | Two school days |
| Adviser decision clock | Three school days |
| Auditor decision clock | Three school days |
| Employer answer clock | Five school days |
| Student journey | Completion with no office visit |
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
| Student progress | Student ID, name, program, section course, company, start, end, approved minutes, course minutes, remaining minutes, evaluation summary, completion status |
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
