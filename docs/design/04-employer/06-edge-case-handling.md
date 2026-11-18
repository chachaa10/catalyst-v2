# Employer Edge Case Handling

Role: Employer
Last updated: 2026-11-18
Status: Draft

## 1. How to read an edge case

- A case holds a trigger, the effect, the system action, and the recovery.
- The system action is automatic.
- The recovery names the person who acts.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| EMP-EH-001 | A duplicate company at registration | Covered |
| EMP-EH-002 | The auditor rejects the case | Covered |
| EMP-EH-003 | A posting without a valid MOA | Covered |
| EMP-EH-004 | An edit after the first application | Covered |
| EMP-EH-005 | The membership is revoked | Covered |
| EMP-EH-006 | The supervisor leaves | Covered |
| EMP-EH-007 | The admin rejects the account twice | Covered |
| EMP-EH-008 | The posting closes with open applications | Covered |
| EMP-EH-009 | Two employers join the same company | Covered |
| EMP-EH-010 | The employer email is wrong | Covered |

## 3. Edge case detail

### EMP-EH-001 A duplicate company at registration

Trigger: A new company name and address match an existing company.

Effect: The system blocks the new account.

System: The form shows "This company already exists. Ask to join it."

Recovery: The employer asks to join the existing company. The admin decides the membership.

Traces to: BR-024, EMP-EC-001.

### EMP-EH-002 The auditor rejects the case

Trigger: The auditor rejects the accreditation case.

Effect: No accreditation exists. The posting gate stays closed.

System: The case shows rejected with the failed item.

Recovery: The admin reopens the case. The employer edits the evidence. The auditor decides again.

Traces to: BR-081, EMP-EC-002.

### EMP-EH-003 A posting without a valid MOA

Trigger: The employer publishes without a valid MOA or accreditation.

Effect: The publish action is blocked.

System: The button is disabled. The reason names the missing record.

Recovery: The employer completes the evidence and publishes again.

Traces to: BR-070, EMP-EC-003.

### EMP-EH-004 An edit after the first application

Trigger: The employer edits a posting after the first application.

Effect: The save is blocked.

System: The form is read-only. The reason says "The first application closed the edit."

Recovery: The employer closes the posting and opens a new one.

Traces to: BR-071, EMP-EC-004.

### EMP-EH-005 The membership is revoked

Trigger: The admin revokes the membership of an employer with a live placement.

Effect: The employer loses access to the placement.

System: The placement leaves the list. The admin gets the placement.

Recovery: The admin ends the placement. The employer switches.

Traces to: BR-021, EMP-EC-005.

### EMP-EH-006 The supervisor leaves

Trigger: The named supervisor leaves the company.

Effect: The placement holds a name with no account.

System: The supervisor name stays.

Recovery: The employer names a new supervisor on the placement.

Traces to: BR-079, EMP-EC-006.

### EMP-EH-007 The admin rejects the account twice

Trigger: The employer submits the company again after a rejection.

Effect: The account returns to pending.

System: The state shows pending. The reason stays.

Recovery: The employer corrects the data and submits again.

Traces to: BR-020, EMP-EC-007.

### EMP-EH-008 The posting closes with open applications

Trigger: The employer closes a posting with open applications, interviews, or offers.

Effect: New applications stop. The open work needs a decision.

System: The open applications stay. The interviews stay. The open offers stay.

Recovery: The employer reviews the open applications. The employer rejects or offers. The student answers.

Traces to: BR-071, EMP-DD-001.

### EMP-EH-009 Two employers join the same company

Trigger: Two employers ask to join one company.

Effect: The company can hold one active membership for each employer.

System: Each request enters pending. The admin decides each.

Recovery: The admin approves the members that the company needs.

Traces to: BR-021.

### EMP-EH-010 The employer email is wrong

Trigger: The registration email is wrong.

Effect: The account decision notice fails.

System: The notice shows failed on the admin home.

Recovery: The admin corrects the email. The employer uses the reset link.

Traces to: BR-080, SYS-DD-009.
