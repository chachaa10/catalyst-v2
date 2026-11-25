# Admin Data, Notifications, and Reports

Role: Admin
Last updated: 2026-11-25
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

The student ID holds eight digits (BR-093). The program list is fixed (BR-011).

### Program list

The list is fixed. A new program needs a code change.

| Code | Program | OJT year |
| --- | --- | --- |
| bsa | BS Accountancy | 4 |
| bsais | BS Accounting Information System | 4 |
| bsat | BS Accounting Technology | 4 |
| bsba | BS Business Administration | 4 |
| bsce | BS Civil Engineering | 3 |
| bscrim | BS Criminology | 4 |
| bael | BA English Language | 4 |
| bshrm | BS Hotel and Restaurant Management | 4 |
| bshm | BS Hospitality Management | 4 |
| bsis | BS Information Systems | 4 |
| bspsych | BS Psychology | 4 |
| beed | Bachelor of Elementary Education | 4 |
| bsed | BS Education | 4 |
| bped | BS Physical Education | 4 |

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
| Exception type | Yes | An Admin action listed in ADM-D-038 |
| Reason | Yes | The audit reads it (BR-022) |
| Target record | Yes | The record that changes |

## 2. Data this role views

The Admin views roster and account records for school setup and support. The Admin can view the audit trail within that scope.

The adviser reviews OJT submissions. Do not put individual hours, WARs, or reports in an Admin progress view.

## 3. Field rules

- One row per student ID (BR-016).
- One active term (BR-019).
- One active company membership for each employer (BR-021).
- One OJT course belongs to each program. The program sets the OJT year (BR-011).
- Advisers assigned to a program set its hours target. The Admin does not edit this value (ADM-D-039).
- The section code holds the program code, the year level, and the section letter (BR-009).
- A student stays in the section of the enrollment (BR-010).

## 4. Notifications

Route company and Employer representative requests to the Company Auditor. Do not send accreditation expiry warnings for this release.

Follow the [privacy process](../shared/privacy-and-terms.md) for a data subject request.

An invited staff account receives one email with a one-time link (BR-018).

## 5. Reports and records

The Admin report shows totals by program, term, and OJT status. It does not show student names, individual hours, or OJT submissions.

## 6. Export and print

The CSV uses the current filter and the same totals as the Admin report. It does not add student rows.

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

None.
