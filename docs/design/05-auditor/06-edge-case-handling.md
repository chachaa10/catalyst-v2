# Company Auditor Edge Case Handling

Role: Company Auditor
Last updated: 2026-11-18
Status: Draft

## 1. How to read an edge case

- A case holds a trigger, the effect, the system action, and the recovery.
- The system action is automatic.
- The recovery names the person who acts.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| AUD-EH-001 | No auditor holds the case | Covered |
| AUD-EH-002 | The auditor has a link to the company | Covered |
| AUD-EH-003 | The term ends before the decision | Covered |
| AUD-EH-004 | The employer corrects the evidence | Covered |
| AUD-EH-005 | The evidence file fails the type check | Covered |
| AUD-EH-006 | The admin reassigns the case | Covered |
| AUD-EH-007 | Two auditors claim the same case | Covered |

## 3. Edge case detail

### AUD-EH-001 No auditor holds the case

Trigger: The employer submits a case and the admin assigns no auditor.

Effect: The case waits with no decider.

System: The case shows as unassigned. The queue shows the age.

Recovery: The admin assigns the case. After 2 school days, any auditor can claim it.

Traces to: BR-089, AUD-EC-001.

### AUD-EH-002 The auditor has a link to the company

Trigger: The auditor holds a family or business link to the company.

Effect: The decision has a bias risk.

System: The conflict form asks for the link and a note.

Recovery: The auditor declares the link. The admin reassigns the case with a reason.

Traces to: BR-092, AUD-EC-002.

### AUD-EH-003 The term ends before the decision

Trigger: The term ends while the case waits.

Effect: The approval has no valid term.

System: The case state becomes closed_unapproved.

Recovery: The employer opens a new case for the next term.

Traces to: BR-090, AUD-EC-003.

### AUD-EH-004 The employer corrects the evidence

Trigger: The auditor rejects the case.

Effect: No accreditation exists. The posting gate stays closed.

System: The case shows rejected with the failed item.

Recovery: The admin reopens the case. The employer edits the evidence. The auditor decides again.

Traces to: BR-081, AUD-EC-004.

### AUD-EH-005 The evidence file fails the type check

Trigger: The type check rejects an uploaded file.

Effect: The auditor cannot read the file.

System: The file shows rejected. The download is disabled.

Recovery: The employer uploads the file again.

Traces to: BR-076, AUD-EC-005.

### AUD-EH-006 The admin reassigns the case

Trigger: The admin moves the case to another auditor.

Effect: The first auditor loses access.

System: The queue drops the case. The new auditor gets the notice.

Recovery: The new auditor reads the case and decides.

Traces to: BR-085, AUD-EC-006.

### AUD-EH-007 Two auditors claim the same case

Trigger: Two auditors claim an unassigned case at the same time.

Effect: One claim can overwrite the other.

System: The case holds a version. The first claim wins. The second sees "The case is already claimed."

Recovery: The second auditor returns to the queue.

Traces to: BR-089.
