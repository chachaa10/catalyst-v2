# Company Auditor Edge Cases

Role: Company Auditor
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
| [AUD-EC-001](#aud-ec-001-no-auditor-holds-the-case) | No auditor holds the case | Covered |
| [AUD-EC-002](#aud-ec-002-the-auditor-has-a-link-to-the-company) | The auditor has a link to the company | Covered |
| [AUD-EC-003](#aud-ec-003-the-term-ends-before-the-decision) | The term ends before the decision | Covered |
| [AUD-EC-004](#aud-ec-004-the-employer-corrects-the-evidence) | The employer corrects the evidence | Covered |
| [AUD-EC-005](#aud-ec-005-the-evidence-file-fails-a-check) | The evidence file fails a check | Covered |

| [AUD-EC-006](#aud-ec-006-the-admin-reassigns-the-case) | The admin reassigns the case | Covered |

## 3. Edge cases

### AUD-EC-001 No auditor holds the case

Trigger: The employer submits a case and the admin assigns no auditor.

Effect: The case waits with no decider.

Rule: BR-089 lets an authorized auditor claim an unassigned request at any time. No timer applies.


Recovery: The admin assigns the case, or an auditor claims it.

Status: Covered.

Affects: BR-085.

### AUD-EC-002 The auditor has a link to the company

Trigger: The auditor holds a family or business link to the company.

Effect: The decision has a bias risk.

Rule: BR-092 uses a declaration and a reassignment.

Recovery: The auditor declares the conflict and loses access. The Admin reassigns the request. The auditor cannot claim it again.


Status: Covered.

Affects: BR-085.

### AUD-EC-003 The term ends before the decision

Trigger: The term ends while an accreditation request waits. Registration requests remain open.


Effect: The approval has no valid term.

Rule: BR-090 closes the case unapproved.

Recovery: The employer opens a new case for the next term.

Status: Covered.

Affects: BR-088.

### AUD-EC-004 The employer corrects the evidence

Trigger: The auditor returns an unclear, incomplete, or expired document with a reason.

Effect: The request needs correction. The company does not gain accreditation.

Recovery: The submitter replaces the named document in the same request. The Admin does not need to reopen it.

Status: Covered.

Affects: AUD-D-010.


### AUD-EC-005 The evidence file fails a check

Trigger: The file fails the type or size check.

Effect: The system rejects the upload.

Rule: PCR-001 sets the file checks.

Recovery: The submitter uploads an allowed file.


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

- AUD-WF-001 covers term end, evidence correction, and rejection.
- AUD-WF-002 covers a legal identity change.
- AUD-WF-003 covers unassigned requests, conflicts, and reassignment.


## 5. Open questions

None.
