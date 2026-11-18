# Company Auditor Rules, Permissions, and Notifications

Role: Company Auditor
Last updated: 2026-11-18
Status: Draft

## 1. Rule enforcement

| Rule | Check | Where | On break |
| --- | --- | --- | --- |
| BR-084 | The auditor verifies a company for one program and one term | Case detail | The case is absent |
| BR-085 | The admin assigns the case. The auditor sees the assigned cases only | Every query | The row is absent |
| BR-086 | The case holds the licence, the registration, the MOA, the program, and the term | Case detail | The submit blocks |
| BR-087 | The decision holds a reason. A rejection names the failed item | Decision form | "The reason is needed." "Name the failed item." |
| BR-088 | The accreditation starts at approval and ends at the term end | Approval | The end date is the term end |
| BR-089 | The admin assigns within 2 school days. Then any auditor can claim | Claim action | The claim is disabled |
| BR-090 | A case that passes the term end closes unapproved | Term end | The state becomes closed_unapproved |
| BR-091 | Three auditor notices | Notice design | The notice is missing |
| BR-092 | A conflict declaration moves the case | Conflict form | The case leaves the queue |

## 2. Permissions applied

| Screen | View | Create | Edit | Approve | Hidden or disabled |
| --- | --- | --- | --- | --- | --- |
| Case queue | Assigned cases | - | - | - | An unassigned case is absent before 2 school days |
| Case detail | Assigned case | - | - | - | A student record is absent |
| Decision form | Assigned case | - | - | Approve, reject | The form is absent before the assignment |
| Conflict declaration | Assigned case | Declaration | - | - | - |
| Compliance report | Assigned cases | - | - | - | The export needs `report: export` |

The auditor never edits a company record or a document.
The auditor never reads student data or grades.

## 3. Notifications received

| Event | When | Template |
| --- | --- | --- |
| New assigned case | The admin assigns a case | N-AUD-01 |
| Reassigned case | The admin moves a case | N-AUD-02 |
| Expiry warning | 30 days before an accreditation end | N-AUD-03 |

## 4. Reports and exports

| Report | Filters | Export |
| --- | --- | --- |
| Accreditation and compliance | Term, program, case state, auditor, end date | CSV |

The auditor sees the assigned cases only.

## 5. Audit entries

| Action | Row |
| --- | --- |
| Case decision | Actor, role, action, target, decision, reason, failed item, time, outcome |
| Conflict declaration | Actor, role, action, target, link, time, outcome |
| Case claim | Actor, role, action, target, time, outcome |
| Sensitive read | Actor, role, action, target file, time, outcome |
| Denied action | Actor, role, action, target, reason, outcome |

## 6. Data touched

| Data item | Read | Write |
| --- | --- | --- |
| Verification case | Assigned | Decision, conflict |
| Company | Case company | No |
| Company document, MOA | Case evidence | No |
| Accreditation | Assigned | No |
| Student | No | No |
| Application, offer, placement | No | No |
| Report | Assigned cases | No |
