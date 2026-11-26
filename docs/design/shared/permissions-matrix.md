# Permissions Matrix

Scope: shared (Part A4)
Last updated: 2026-11-18
Status: Draft

The [LCC OJT workflow](../../shared/lcc-ojt-workflow.md) governs the first release. Use it instead of earlier design decisions for accreditation, time entries, and evaluation.

## 1. How to read the matrix

- A cell lists the actions that the role holds on the resource.
- A dash means no action. The screen hides the control.
- The matrix grants an action. The record scope limits the rows.
- The scope rules sit in section 4.
- The resource and action names stay fixed in code.

## 2. Role summary

| Role | Scope | Main limit |
| --- | --- | --- |
| Admin | School setup, roster, account support, and adviser assignments | Sees aggregate OJT reports. Does not review OJT work or approve recruitment. |
| OJT Adviser | The placements where the adviser is the adviser of record | Does not read company documents |
| Student | Own records and published postings | Does not read another student |
| Employer | Own company through one active membership | Does not edit a student record |
| Company Auditor | Assigned Review Requests. Read-only company evidence before claim. | Does not read student data |

## 3. Resource and action matrix

| Resource | Admin | OJT Adviser | Student | Employer | Company Auditor |
| --- | --- | --- | --- | --- | --- |
| account | read, create, update, deactivate | read, update (own) | read, update (own) | read, update (own) | read, update (own) |
| permission | read, update | — | — | — | — |
| invitation | create | — | — | — | — |
| term | read, create, update, state | read | read | read | read |
| section | read, create, update | read | read (own) | — | — |
| section_course | read, create, update | read (own) | read (own) | — | — |
| course | read | read (assigned programs) | read (own) | — | — |
| program_hours_target | read | read, update (assigned programs) | read (own) | — | — |
| student | read, create, import, update | read (own placements) | read (own) | read (applicant or placement, narrow fields) | — |
| enrollment | read, update | read (own section courses) | read (own) | — | — |
| company | read, suspend, reinstate | read (placement company) | read (posting company) | read, create, update (own) | read, decide (assigned request) |
| membership | read | — | — | read, create (own) | read, decide (assigned request) |
| company_document | read | — | — | upload, read (own) | read, decide (case) |
| clearance_folder | — | read, decide (assigned student) | read, create (own) | — | — |
| case | read (assignment data), assign | — | — | read, create (own) | read, decide (assigned) |
| posting | read | — | read (published, own program) | read, create, update, publish, close, reopen (own) | — |
| application | read | — | read, create, withdraw (own) | read, review (own postings) | — |
| interview | read | — | read (own) | read, create (own) | — |
| offer | read | — | read, respond (own) | read, create, withdraw (own) | — |
| placement | read, end, move | read (adviser of record) | read (own) | read (own company) | — |
| journal | — | — | read, create, update, delete (own) | — | — |
| weekly_report | — | read, decide (adviser of record) | read, create, delete draft (own) | — | — |
| narrative_report | — | read, decide (adviser of record) | read, create (own) | — | — |
| announcement | read | read, create, update, delete (own section courses) | read (own) | — | — |
| document | — | read, download (assigned OJT submissions) | read, download (own files) | read, download (own files and allowed applicant files) | read, download (recruitment evidence) |
| report | read, export (aggregate only) | read, export (workload) | read (own progress) | read, export (company engagement) | read, export (company reviews) |
| audit | read | — | — | — | — |
| archive | read | — | — | — | — |
| data_request | read, decide | — | create, read (own) | — | — |

## 4. Record scope rules

- Admin: access roster and account data for school operations. Access only the placement data needed for reassignment. No access to routine OJT files.
- Adviser: the placements where the adviser is the adviser of record. The section courses assigned to the adviser. The adviser account holds the institution scope. The section course link limits the rows.
- Student: the own student record, the own applications, the own placement, and the own files. The published postings for the own program and the active term.
- Employer: the own company through one active membership. The own postings, applications, placements, and files.
- Auditor: read company evidence on assigned and unclaimed Review Requests. Only the owner can decide. Log each evidence read.

The employer reads these student fields only: name, program, and year level. The employer does not read the student email, the student ID, or another student record.

The absolute blocks are scope rules. The matrix cannot override them.

- The auditor reads no student data.
- The adviser reads no company registration evidence. The adviser checks the MOA in the student’s initial folder.
- A student reads no other student.

## 5. Hidden, disabled, and denied

- The screen hides an action when the permission is absent.
- Only an adviser assigned to the program can change its hours target. The server checks this scope.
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
