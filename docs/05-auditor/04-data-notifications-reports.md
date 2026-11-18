# Company Auditor Data, Notifications, and Reports

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. Data this role enters

| Field | Record | Note |
| --- | --- | --- |
| Decision | Verification case | Approve or reject |
| Reason | Verification case | BR-087 |
| Failed item | Verification case | A rejection names it (BR-087) |

## 2. Data this role views

| Record | Content |
| --- | --- |
| Case | The company, the program, the term, and the evidence |
| Company | The public company data |
| Evidence | The licence, the registration, and the MOA |

The auditor does not read student data or grades (BR-084).

## 3. Field rules

- The case holds one company, one program, and one term (BR-086).
- The auditor decides an assigned case only (BR-085).
- The accreditation ends at the term end (BR-088).

## 4. Notifications

The auditor receives three notices by email (BR-091).

| Notice | When |
| --- | --- |
| New assigned case | The admin assigns a case |
| Reassigned case | The admin moves a case |
| Expiry warning | 30 days before an accreditation end date |

## 5. Reports and records

The accreditation and compliance report shows the assigned case rows (BR-005).

The report shows the assigned cases, the case status, and the expiry date.

## 6. Export and print

Open.

## 7. Audit trail

Each decision writes one audit row (BR-029).

## 8. Open questions

None.
