# Permissions Matrix

Scope: shared (Part A4)
Last updated: 2026-11-18
Status: Draft

## 1. How to read the matrix

- A cell lists the actions that the role holds on the resource.
- A dash means no action. The screen hides the control.
- The matrix grants an action. The record scope limits the rows.
- The scope rules sit in section 4.
- The resource and action names stay fixed in code.

## 2. Role summary

| Role | Scope | Main limit |
| --- | --- | --- |
| Admin | All records of the school | Does not decide a MOA, a company document, or an accreditation |
| OJT Adviser | The placements where the adviser is the adviser of record | Does not read company documents |
| Student | Own records and published postings | Does not read another student |
| Employer | Own company through one active membership | Does not edit a student record |
| Company Auditor | Assigned cases only | Does not read student data |

## 3. Resource and action matrix

| Resource | Admin | OJT Adviser | Student | Employer | Company Auditor |
| --- | --- | --- | --- | --- | --- |
| account | read, create, update, deactivate | read, update (own) | read, update (own) | read, update (own) | read, update (own) |
| permission | read, update | — | — | — | — |
| invitation | create | — | — | — | — |
| term | read, create, update, state | read | read | read | read |
| section | read, create, update | read | read (own) | — | — |
| section_course | read, create, update | read (own) | read (own) | — | — |
| course | read, update | read (own section courses) | read (own) | — | — |
| student | read, create, import, update | read (own placements) | read (own) | read (applicant or placement, narrow fields) | — |
| enrollment | read, update | read (own section courses) | read (own) | — | — |
| company | read, decide, suspend, reinstate | read (placement company) | read (posting company) | read, create, update (own, before accreditation) | read (case company) |
| membership | read, decide | — | — | read, create (own) | — |
| company_document | read | — | — | upload, read (own) | read, decide (case) |
| moa | read | — | — | upload, read (own) | read, decide (case) |
| case | read, assign, reopen | — | — | read, create (own) | read, decide (assigned) |
| accreditation | read | — | — | read (own) | read |
| posting | read | — | read (published, own program) | read, create, update, publish, close, reopen (own) | — |
| application | read | — | read, create, withdraw (own) | read, review (own postings) | — |
| interview | read | — | read (own) | read, create (own) | — |
| offer | read | — | read, respond (own) | read, create, withdraw (own) | — |
| placement | read, end, move | read (adviser of record) | read (own) | read (own company) | — |
| time_entry | read | read (adviser of record) | read, create, update (own, before decision) | read, decide (own placement) | — |
| weekly_report | read | read, decide (adviser of record) | read, create (own) | read, comment (own placement) | — |
| evaluation | read, reopen | read, create (adviser of record) | read (own, after both submit) | read, create (own placement) | — |
| completion | read, override | read, confirm (adviser of record) | read (own) | read, confirm (own placement) | — |
| announcement | read | read, create, update, delete (own section courses) | read (own) | — | — |
| document | read, download | read, download (placement files) | read, download (own files) | read, download (own files) | read, download (case evidence) |
| report | read, export | read, export (workload) | read (own progress) | read, export (company engagement) | read, export (compliance) |
| audit | read | — | — | — | — |
| archive | read | — | — | — | — |
| data_request | read, decide | — | create, read (own) | — | — |

## 4. Record scope rules

- Admin: every record of the school. A sensitive read needs no reason (BR-097).
- Adviser: the placements where the adviser is the adviser of record. The section courses assigned to the adviser. The adviser account holds the institution scope. The section course link limits the rows.
- Student: the own student record, the own applications, the own placement, and the own files. The published postings for the own program and the active term.
- Employer: the own company through one active membership. The own postings, applications, placements, and files.
- Auditor: the assigned cases only. The case company profile and the case evidence.

The employer reads these student fields only: name, program, and year level. The employer does not read the student email, the student ID, or another student record.

The absolute blocks are scope rules. The matrix cannot override them.

- The auditor reads no student data.
- The adviser reads no company document and no MOA.
- A student reads no other student.

## 5. Hidden, disabled, and denied

- The screen hides an action when the permission is absent.
- The course hours save is hidden without `course: update`.
- The screen disables an action when the record state blocks it. The control shows the reason.
- A hidden action is not a security boundary. The server checks each action.
- A direct request to a hidden action returns a denial.
- A denial writes an audit row with the outcome "denied".

## 6. Denial logging

The audit row holds the actor, the role, the action, the target, the time, and the outcome.
The reason field holds "no permission" or "out of scope".
The read audit rule sits in A8.

## 7. Open questions and risks

- SYS-OQ-107: Answered. The setup command sets the school name and the time zone. The admin reads them. No edit screen in the first release.
- Risk: The admin can grant a wide action by mistake. The self-lock guard covers the admin only. The audit row shows each change.
- Risk: The absolute blocks live in code, not in the matrix. A code change can remove them. The review must check them.
- Risk: The employer reads applicant fields. A wrong field mask can show the student email.
