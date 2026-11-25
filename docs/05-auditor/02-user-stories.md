# Company Auditor User Stories

Role: Company Auditor
Last updated: 2026-11-25
Status: Confirmed

## 1. How to read a story

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- Each acceptance line is a test.

## 2. Story index

Review Requests: AUD-US-001 to AUD-US-006 and AUD-US-009 to AUD-US-010.

Notices and reports: AUD-US-007 to AUD-US-008.

## 3. Stories

### AUD-US-001 Read the assigned case list

As an auditor, I want to see the cases assigned to me, so that I know my queue.

Acceptance: the list shows the auditor’s assigned requests and unclaimed requests. It shows the review type and company. Accreditation requests also show the program and term.

Affects: AUD-D-002, BR-085. Status: Confirmed.

### AUD-US-002 Read the case evidence

As an auditor, I want to read the evidence, so that I can decide.

Acceptance:
- The request shows company evidence for that review type, not student data.
- An authorized auditor can open evidence before claim. Catalyst logs the read.
- File access follows PCR-001 and the privacy release checks.

Affects: AUD-D-009, BR-086, PCR-001. Status: Confirmed.

### AUD-US-003 Decide a case

As an auditor, I want to decide a case, so that the employer knows the result.

Acceptance:
- Only the assigned auditor can approve, return an item for correction, or reject.
- Each action records a reason, the auditor, and the date.
- A correction or rejection names the item or criterion that failed.

Affects: AUD-D-004, BR-087, BR-088. Status: Confirmed.

### AUD-US-004 Declare a conflict of interest

As an auditor, I want to declare a link to the company, so that the case moves to another auditor.

Acceptance: the form records the conflict. The auditor loses access at once and cannot claim the request again. The Admin reassigns it with a reason.

Affects: AUD-D-008, BR-092. Status: Confirmed.

### AUD-US-005 Claim an unassigned case

As an auditor, I want to claim an unassigned request, so that I can review it.

Acceptance: an authorized auditor can claim the request at any time. Only one assignment or claim succeeds. The record shows the owner and the date.

Affects: AUD-D-009, BR-089. Status: Confirmed.

### AUD-US-006 Read a reassigned case

As an auditor, I want to read a case reassigned to me, so that I can decide it.

Acceptance: the new auditor reads the case and the evidence. The old auditor loses access. The audit row names the old auditor, the new auditor, and the reason.

Affects: AUD-D-002, BR-085. Status: Confirmed.

### AUD-US-007 Receive the auditor notices

As an auditor, I want three notices by email, so that no case waits.

Acceptance: the system sends a notice for a new assigned case, a reassigned case, and an expiry warning at 30 days. Each notice names the case.

Affects: AUD-D-007, BR-091. Status: Confirmed.

### AUD-US-008 Read the compliance report

As an auditor, I want the accreditation and compliance report, so that I see the cases and the expiry.

Acceptance: the report shows the assigned cases, the case status, and the expiry date. Open: the full columns.

Affects: BR-005, AUD-D-004. Status: Confirmed.

### AUD-US-009 Review a corrected document

As an auditor, I want to see the replacement document in the same request, so that I can check the correction.

Acceptance:
- The submitter can replace the file after a correction without an Admin reopen.
- The request keeps the old evidence and reasons. The new decision names the evidence version the auditor checked.
- A final rejection still follows the existing Admin reopen process.

Affects: AUD-D-010, AUD-WF-001. Status: Confirmed.

### AUD-US-010 Decide accreditation for a new term

As an auditor, I want to reuse valid evidence, so that I do not ask a company to submit the same evidence again.

Acceptance:
- The new term has a separate decision.
- The auditor can reference unchanged valid files and ask the submitter to replace expired or changed files.
- The previous term’s approval does not carry forward.

Affects: AUD-D-010, AUD-WF-001. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- The stories cover ownership, evidence access, corrections, decisions, renewal, and notices.
