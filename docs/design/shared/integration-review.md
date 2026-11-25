# Integration Review

Scope: shared (Part C)
Last updated: 2026-11-18
Status: Earlier design for reference

This review checks the earlier plan, not the LCC first release. Use the [LCC coverage check](../../shared/lcc-ojt-coverage.md) for the current walkthrough.

## 1. Purpose

The review checks the five role designs together.
It covers the cross-role flows, the conflicts, the hand-offs, the permissions, the data use, and the coverage.
It closes Part C.

## 2. Cross-role flows end to end

| Flow | Steps | Roles | Result |
| --- | --- | --- | --- |
| Company onboarding | Register, company or join, evidence, admin approval, case, auditor decision, accreditation | Employer, Admin, Auditor | Complete |
| Posting and application | Gate, publish, apply, review, interview, offer, accept, placement | Employer, Student, Admin | Complete |
| Hours and report | Entry, employer decision, report, adviser decision, approved hours | Student, Employer, Adviser | Complete |
| Evaluation and completion | Employer scores, adviser scores, employer confirm, adviser confirm, form | Employer, Adviser, Student | Complete |
| Suspension | Suspend, stop new work, cancel the open offer and application, keep the live placement | Admin, Employer, Student | Complete |
| Membership switch | Ask, live placement blocks, admin ends, switch | Employer, Admin | Complete |
| Data request | Submit, decide, export or correct, audit | Student, Admin | Complete |

## 3. Conflicts checked

| Conflict | Resolution | Status |
| --- | --- | --- |
| Announcement audience | ADV-DD-001. The assigned section courses win | Resolved |
| Read audit | SYS-DD-012. A sensitive read writes a row | Resolved |
| Placement fields | SYS-DD-005. The design adds the fields | Resolved |
| Posting close with open work | EMP-DD-001. The open work continues | Resolved |
| Employer expiry warning | PCR-002. The employer gets a seventh notice | Resolved |
| Student ID and program change | SYS-DD-006. Unique among active records | Resolved |
| One role for each account | SYS-DD-008 and the architecture rule | Resolved |
| Email only | SYS-DD-003. The board is the only in-app list | Resolved |

## 4. Hand-offs checked

| Hand-off | From | To | Trigger | Result |
| --- | --- | --- | --- | --- |
| Company submission | Employer | Admin | The employer submits | N-ADM-01 |
| Membership request | Employer | Admin | The employer asks to join | N-ADM-02 |
| Case assignment | Admin | Auditor | The employer submits the case | N-AUD-01 |
| Report comment | Student | Employer | The report uploads | N-EMP-04 |
| Report decision | Adviser | Student | The adviser decides | N-STU-05 |
| Offer | Employer | Student | The employer sends | N-STU-02 |
| Offer answer | Student | Employer | The student answers | N-EMP-02 |
| Completion | Employer then Adviser | Student | The adviser confirms | N-STU-06 |
| Suspension | Admin | Student | The admin suspends | The reason shows |
| Deactivation | Admin | All roles | The admin deactivates | The sessions end |
| Notice failure | System | Admin | Three tries fail | The home count |

## 5. Permission gaps

- The matrix and the five role sections use the same 29 resources.
- The auditor holds no student action. The matrix row shows a dash.
- The adviser holds no company document action. The matrix row shows a dash.
- The student holds no other student action. The scope returns the own row.
- The employer reads the applicant name, the program, and the year level only (EMP-DD-002).
- The admin reads the company evidence and decides the account only.
- No role holds an action that the matrix forbids.
- No matrix cell lacks a screen or a job.

## 6. Data use

| Data item | Used by |
| --- | --- |
| DM-001 to DM-004 | The staff and permission screens, and auth |
| DM-005 | Auth and the session |
| DM-006 to DM-013 | The setup screens and the reports |
| DM-014, DM-015 | The student screens and the data request screen |
| DM-016 to DM-021 | The company, membership, document, case, and report screens |
| DM-022 to DM-031 | The posting, application, placement, and announcement screens |
| DM-032 | Every file screen |
| DM-033 | The admin home and the delivery job |
| DM-034 | The audit screen |
| DM-035 | The background job |

No screen uses no data item.

## 7. Coverage and readiness

| Check | Result |
| --- | --- |
| Stories traced | 78 of 78. 100% |
| Screens | 72 |
| Forms | 44 |
| Workflows | 14 |
| Design decisions | 30 |
| Plan change requests | 2 confirmed. 0 open |
| Screen states | 4 for each screen |
| Workflow status, failure, and notices | Present for each workflow |
| Permission conflicts | None |
| Data items without a screen or job | None |

The design is ready to build.
The 90% target is met at 100%.

## 8. Remaining risks

- No malware scan (PCR-001). A bad file can reach the school and other employers.
- The Gmail cap can delay a notice. The queue spreads a batch.
- One region holds the database and the bucket.
- Two admins hold the widest access.
- The student holds no export in the first release.
- The import takes CSV only.
- A closed term has no reopen.
- The archive has no restore.
