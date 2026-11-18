# Company Auditor User Stories

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a story

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- Each acceptance line is a test.

## 2. Story index

Cases: AUD-US-001 to AUD-US-006.

Notices and reports: AUD-US-007 to AUD-US-008.

## 3. Stories

### AUD-US-001 Read the assigned case list

As an auditor, I want to see the cases assigned to me, so that I know my queue.

Acceptance: the list holds the assigned cases only. Each row shows the company, the program, the term, and the age. An unassigned case stays hidden.

Affects: AUD-D-002, BR-085. Status: Confirmed.

### AUD-US-002 Read the case evidence

As an auditor, I want to read the evidence, so that I can decide.

Acceptance: the case shows the licence, the registration, the MOA, and the program and term data. A file stays closed until the scan is clean (BR-076).

Affects: AUD-D-003, BR-086, BR-076. Status: Confirmed.

### AUD-US-003 Decide a case

As an auditor, I want to decide a case, so that the employer knows the result.

Acceptance: the decision is approve or reject. The form holds a reason. A rejection names the failed item. The approval records the auditor and the time.

Affects: AUD-D-004, BR-087, BR-088. Status: Confirmed.

### AUD-US-004 Declare a conflict of interest

As an auditor, I want to declare a link to the company, so that the case moves to another auditor.

Acceptance: the form holds the link and a note. The case leaves the own list. The admin reassigns it with a reason.

Affects: AUD-D-008, BR-092. Status: Confirmed.

### AUD-US-005 Claim an unassigned case

As an auditor, I want to claim an unassigned case after two school days, so that the case does not wait.

Acceptance: the claim works after two school days. The first claim wins. The claim records the auditor and the time.

Affects: AUD-D-005, BR-089. Status: Confirmed.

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

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- 8 stories cover the confirmed decisions.
- All 8 stories carry the Confirmed status.
