# Admin Data, Notifications, and Reports

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. Data this role enters

### Student record

| Field | Needed | Note |
| --- | --- | --- |
| Student ID | Yes | The sign-in name (ADM-D-006) |
| First name | Yes | - |
| Middle name | No | Can stay empty (ADM-D-020) |
| Surname | Yes | - |
| Extension name | No | Can stay empty (ADM-D-020) |
| Year level | Yes | - |
| Program | Yes | - |
| Section course | Yes | - |
| Email | Yes | The notice address (ADM-D-006) |

The student ID holds eight digits (BR-093). Open: the program list.

### Section

| Field | Needed | Note |
| --- | --- | --- |
| Section code | Yes | Program code, year level, and section letter (ADM-D-007) |
| Year level | Yes | The section stores it (ADM-D-007) |
| Program | Yes | - |
| Term | Yes | - |

### Override

| Field | Needed | Note |
| --- | --- | --- |
| Override type | Yes | One of six (ADM-D-019) |
| Reason | Yes | The audit reads it (BR-022) |
| Target record | Yes | The record that changes |

## 2. Data this role views

All records of the institution.

The admin views the audit row for each state change and each override (BR-029).

Open: the exact read scope for a sensitive record (ADM-OQ-003).

## 3. Field rules

- One row per student ID (BR-016).
- One active term (BR-019).
- One active company membership for each employer (BR-021).
- OJT1 belongs to year 3 and OJT2 belongs to year 4 (BR-011).
- The practicum course holds the default minutes (BR-012).
- The section code holds the program code, the year level, and the section letter (BR-009).
- A student stays in the section of the enrollment (BR-010).

## 4. Notifications

The admin receives four notices by email (BR-027).

| Notice | When |
| --- | --- |
| Company submission | The employer submits a company account |
| Membership request | The employer asks to join a company |
| Expiry warning | 30 days before a MOA or an accreditation end date |
| Data request | The student submits a data subject request |

An invited staff account receives one email with a one-time link (BR-018).

## 5. Reports and records

The system provides five reports (BR-005).

| Report | Content |
| --- | --- |
| Student progress | Student ID, name, program, section course, company, start, end, approved minutes, course minutes, remaining minutes, evaluation summary, completion status |
| Company engagement | Company, accreditation status, MOA end date, active postings, applications, offers, placements, completed students |
| Adviser workload | Adviser, section course, students, pending reports, oldest pending report, pending evaluations, completed placements |
| Accreditation and compliance | Company, program, term, case status, assigned auditor, MOA end date, accreditation end date, posting count |
| Admin global | Counts by program, term, company status, and placement status. A completion rate and the open overrides (BR-028) |

## 6. Export and print

Each report exports to CSV with the current filter.

## 7. Audit trail

The audit trail holds one row for each state change and each override (BR-029).

| Field | Meaning |
| --- | --- |
| Actor | The user who acted |
| Role | The role of the actor |
| Action | The state change or the override |
| Target | The record that changed |
| Reason | The reason text, where the action needs one |
| Time | The moment of the action |
| Outcome | The result, for example done or denied |

The rows stay for the term plus one academic year, then move to the archive (BR-030).

## 8. Open questions

- ADM-OQ-003: does the admin give a reason before a sensitive read?
- ADM-OQ-011: what is the student ID format?
- ADM-OQ-004: does a re-import move a student who holds a live placement?
- ADM-OQ-006: does an employer keep read access to the old company after a switch?
- ADM-OQ-010: does a suspension cancel an open offer?
