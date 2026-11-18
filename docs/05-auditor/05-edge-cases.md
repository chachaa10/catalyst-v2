# Company Auditor Edge Cases

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read an edge case

- Each case holds a trigger, an effect, a rule, a recovery, and a status.
- The status is Covered, Proposed, or Open.
- A Covered case follows a confirmed decision.
- An Open case needs a decision.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| [AUD-EC-001](#aud-ec-001-no-auditor-holds-the-case) | No auditor holds the case | Covered |
| [AUD-EC-002](#aud-ec-002-the-auditor-has-a-link-to-the-company) | The auditor has a link to the company | Covered |
| [AUD-EC-003](#aud-ec-003-the-term-ends-before-the-decision) | The term ends before the decision | Covered |
| [AUD-EC-004](#aud-ec-004-the-employer-corrects-the-evidence) | The employer corrects the evidence | Covered |
| [AUD-EC-005](#aud-ec-005-the-evidence-file-fails-the-scan) | The evidence file fails the scan | Covered |
| [AUD-EC-006](#aud-ec-006-the-admin-reassigns-the-case) | The admin reassigns the case | Covered |

## 3. Edge cases

### AUD-EC-001 No auditor holds the case

Trigger: The employer submits a case and the admin assigns no auditor.

Effect: The case waits with no decider.

Rule: BR-089 gives a two-school-day limit and a claim path.

Recovery: The admin assigns the case, or an auditor claims it.

Status: Covered.

Affects: BR-085.

### AUD-EC-002 The auditor has a link to the company

Trigger: The auditor holds a family or business link to the company.

Effect: The decision has a bias risk.

Rule: BR-092 uses a declaration and a reassignment.

Recovery: The auditor declares the link, and the admin reassigns the case.

Status: Covered.

Affects: BR-085.

### AUD-EC-003 The term ends before the decision

Trigger: The term ends while the case waits.

Effect: The approval has no valid term.

Rule: BR-090 closes the case unapproved.

Recovery: The employer opens a new case for the next term.

Status: Covered.

Affects: BR-088.

### AUD-EC-004 The employer corrects the evidence

Trigger: The auditor rejects the case.

Effect: No accreditation exists and the posting gate stays closed.

Rule: ADM-D-019 reopens the case. EMP-D-012 lets the employer edit the evidence.

Recovery: The admin reopens the case, and the auditor decides again.

Status: Covered.

Affects: ADM-D-019, EMP-D-012.

### AUD-EC-005 The evidence file fails the scan

Trigger: The scan finds a problem in an uploaded file.

Effect: The auditor cannot read the file.

Rule: BR-076 blocks a download until the scan is clean.

Recovery: The employer uploads the file again.

Status: Covered.

Affects: BR-076.

### AUD-EC-006 The admin reassigns the case

Trigger: The admin moves the case to another auditor.

Effect: The first auditor loses access.

Rule: AUD-D-002 allows a reassignment with a reason.

Recovery: The new auditor reads the case and decides.

Status: Covered.

Affects: AUD-D-002.

## 4. Coverage check against the workflows

- AUD-WF-001 covers the missing assignment, the bias risk, the early term end, the correction, the failed scan, and the reassignment.
- AUD-WF-001 does not cover a missing document or a lost decision record.

## 5. Open questions

None.
