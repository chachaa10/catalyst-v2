# Employer Edge Cases

Role: Employer
Last updated: 2026-11-25
Status: Confirmed

## 1. How to read an edge case

- Each case holds a trigger, an effect, a rule, a recovery, and a status.
- The status is Covered, Proposed, or Open.
- A Covered case follows a confirmed decision.
- An Open case needs a decision.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| [EMP-EC-001](#emp-ec-001-a-duplicate-company-at-registration) | A duplicate company at registration | Covered |
| [EMP-EC-002](#emp-ec-002-the-auditor-rejects-the-case) | The auditor rejects the case | Covered |
| [EMP-EC-003](#emp-ec-003-a-posting-without-a-valid-moa) | A posting without a valid MOA | Covered |
| [EMP-EC-004](#emp-ec-004-an-edit-after-the-first-application) | An edit after the first application | Covered |
| [EMP-EC-005](#emp-ec-005-the-membership-is-revoked) | The membership is revoked | Covered |
| [EMP-EC-006](#emp-ec-006-the-supervisor-leaves) | The supervisor leaves | Covered |
| [EMP-EC-007](#emp-ec-007-the-admin-rejects-the-account-twice) | The admin rejects the account twice | Covered |

## 3. Edge cases

### EMP-EC-001 A duplicate company at registration

Trigger: A new company name and address match an existing company.

Effect: The system blocks the new account.

Rule: BR-024 blocks a duplicate.

Recovery: The employer joins the existing company.

Status: Covered.

Affects: BR-024, EMP-WF-001.

### EMP-EC-002 The auditor rejects the case

Trigger: The auditor rejects the accreditation case.

Effect: No accreditation exists for the program and term. The school’s conditional recruitment policy determines whether recruiting can continue.

Rule: ADM-D-019 gives the admin a reopen with a reason.

Recovery: The admin reopens the case and the auditor decides again.

Status: Covered.

Affects: ADM-D-019, BR-070.

### EMP-EC-003 A posting without a valid MOA

Trigger: The employer publishes without a valid MOA or accreditation.

Effect: Eligible companies can publish conditionally if the school allows it. A student cannot start.

Rule: BR-070 separates recruitment from clearance to start.

Recovery: The employer completes or renews the evidence. The posting shows the actual status.

Status: Covered.

Affects: BR-070.

### EMP-EC-004 An edit after the first application

Trigger: The employer edits a posting after the first application.

Effect: The save is blocked.

Rule: BR-071 allows an edit before the first application only.

Recovery: The employer closes the posting and opens a new one.

Status: Covered.

Affects: BR-071.

### EMP-EC-005 The membership is revoked

Trigger: The admin revokes the membership of an employer with a live placement.

Effect: The employer loses access to the placement.

Rule: EMP-D-016 keeps the placement open if the company can still host the student.

Recovery: An active representative can act. If none remain, new hiring pauses and the adviser can record signed company decisions.

Status: Covered.

Affects: EMP-D-016, EMP-WF-005.

### EMP-EC-006 The supervisor leaves

Trigger: The named supervisor leaves the company.

Effect: The placement holds a name with no account.

Rule: EMP-D-010 names the supervisor without an account.

Recovery: The employer names a new supervisor on the placement.

Status: Covered.

Affects: XR-015.

### EMP-EC-007 The admin rejects the account twice

Trigger: The employer submits a company account again after a rejection.

Effect: The account returns to pending.

Rule: BR-020 allows a new submission with no limit.

Recovery: The employer corrects the data and submits again.

Status: Covered.

Affects: BR-020.

## 4. Coverage check against the workflows

- EMP-WF-001 covers the duplicate company, the rejected case, and the repeated submission.
- EMP-WF-002 covers the missing evidence and the late edit.
- EMP-WF-003 covers a late response, an expired offer, and an incomplete clearance.
- EMP-WF-005 covers the loss of a company representative.

## 5. Open questions

None.
