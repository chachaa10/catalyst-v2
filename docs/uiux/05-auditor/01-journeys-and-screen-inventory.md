# Auditor Journeys and Screen Inventory

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. Role context

- The auditor reads the assigned cases only.
- The auditor reads no student data.
- The auditor decides the company evidence.
- The load is a few cases per week.
- The pressure is the evidence and the conflict.
- The language is English.
- The auditor holds 5 screens.

## 2. User journeys

### J1 Claim and decide

1. Open the queue.
2. Claim a case.
3. Read the company and the evidence.
4. Approve.

The auditor sees the assigned case and the evidence.
The success shows "Case approved" and the accreditation start.

### J2 Reject

1. Open the case.
2. Choose the failed item.
3. Write the reason.
4. Reject.

The auditor sees the failed item and the reason.
The success shows "Case rejected" and the employer notice.

### J3 Declare a conflict

1. Open the case.
2. Open the conflict declaration.
3. Describe the link.
4. Declare.

The auditor sees the case leave the queue.
The success shows "Conflict declared" and the queue.

## 3. Screen inventory

| ID | Screen | Group | Main action |
| --- | --- | --- | --- |
| AUD-SC-001 | Case queue | Cases | Claim |
| AUD-SC-002 | Case detail | Cases | Read the evidence |
| AUD-SC-003 | Decision form | Cases | Approve or reject |
| AUD-SC-004 | Conflict declaration | Cases | Declare |
| AUD-SC-005 | Compliance report | Reports | Export |

## 4. Entry points

- The queue is the entry point after sign-in.
- The assigned cases show first. The unassigned cases show after 2 school days.
- The case detail opens the decision form.
- A conflict returns to the queue and removes the case.
- A decision returns to the queue with the next case.

## 5. Parked items

- A bulk decision. Each case takes one decision.
- A student record. The auditor holds no access.
- A company edit. The auditor decides the evidence only.
