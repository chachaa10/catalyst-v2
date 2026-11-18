# Admin Edge Cases

Role: Admin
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
| [ADM-EC-001](#adm-ec-001-the-invitation-expires) | The invitation expires | Covered |
| [ADM-EC-002](#adm-ec-002-an-adviser-leaves-mid-term) | An adviser leaves mid-term | Covered |
| [ADM-EC-003](#adm-ec-003-the-term-closes-with-hours-short) | The term closes with hours short | Covered |
| [ADM-EC-004](#adm-ec-004-a-row-has-a-duplicate-student-id) | A row has a duplicate student ID | Covered |
| [ADM-EC-005](#adm-ec-005-a-re-import-meets-a-live-placement) | A re-import meets a live placement | Covered |
| [ADM-EC-006](#adm-ec-006-both-admins-lose-access) | Both admins lose access | Covered |
| [ADM-EC-007](#adm-ec-007-the-employer-switches-company) | The employer switches company | Covered |
| [ADM-EC-008](#adm-ec-008-two-accounts-name-the-same-company) | Two accounts name the same company | Covered |
| [ADM-EC-009](#adm-ec-009-a-suspension-meets-an-open-offer) | A suspension meets an open offer | Covered |

## 3. Edge cases

### ADM-EC-001 The invitation expires

Trigger: The invited person opens the link after 48 hours.

Effect: The link fails and the account stays inactive.

Rule: ADM-D-012 sets a 48-hour link.

Recovery: The admin sends a new invitation.

Status: Covered.

Affects: ADM-D-012, BR-018.

### ADM-EC-002 An adviser leaves mid-term

Trigger: An adviser leaves the school and holds live placements.

Effect: The placement keeps an adviser who cannot act.

Rule: ADM-D-010 allows one move with a reason.

Recovery: The admin moves each placement to a new adviser and records the reason.

Status: Covered.

Affects: ADM-D-010, BR-015.

### ADM-EC-003 The term closes with hours short

Trigger: The term closes and a student holds short hours.

Effect: The student cannot start a new placement.

Rule: ADM-D-009 keeps hours open for a placement that started in the term.

Recovery: The student logs the missing hours and the employer approves them.

Status: Covered.

Affects: ADM-D-009, BR-014.

### ADM-EC-004 A row has a duplicate student ID

Trigger: Two import rows carry the same student ID.

Effect: The second row fails.

Rule: ADM-D-011 accepts one row per student ID.

Recovery: The admin fixes the row and runs the import again.

Status: Covered.

Affects: ADM-D-011, BR-016.

### ADM-EC-005 A re-import meets a live placement

Trigger: A second import assigns a new section course to a student with a live placement.

Effect: The placement holds the old section course and the old adviser of record. The enrollment points to the new one.

Rule: ADM-D-029 refuses the row while a live placement exists.

Recovery: The admin moves or ends the placement first.

Status: Covered.

Affects: ADM-D-029, BR-098.

### ADM-EC-006 Both admins lose access

Trigger: Neither admin can sign in.

Effect: No admin action is possible.

Rule: ADM-D-003 gives the setup command.

Recovery: The school runs the setup command and resets one admin account.

Status: Covered.

Affects: ADM-D-003, BR-004.

### ADM-EC-007 The employer switches company

Trigger: The employer activates a membership in a second company.

Effect: The employer loses the active membership in the first company. A live placement in the first company needs an hours approver.

Rule: EMP-D-009 blocks the switch while a live placement exists.

Recovery: The admin ends the placement first.

Status: Covered.

Affects: ADM-D-015, BR-021.

### ADM-EC-008 Two accounts name the same company

Trigger: Two employers create an account with the same company name and address.

Effect: The system blocks the second account.

Rule: ADM-D-018 blocks an exact name and address.

Recovery: The employer joins the existing company.

Status: Covered.

Affects: ADM-D-018, BR-024.

### ADM-EC-009 A suspension meets an open offer

Trigger: The admin suspends a company that holds an open offer or an open application.

Effect: A new offer stops. The fate of the open record is not stated.

Rule: ADM-D-017 stops a new offer and keeps live placements.

Recovery: The suspension cancels the offer and the application, and the student sees the reason.

Status: Covered.

Affects: ADM-D-017, ADM-D-030, BR-023, BR-099.

## 4. Coverage check against the workflows

- ADM-WF-001 covers the duplicate row, the term close, the adviser exit, and the admin lockout.
- ADM-WF-002 covers the repeated submission, the missing reason, and the suspension stop.
- ADM-WF-001 does not cover a missing section course or a failed file scan.

## 5. Open questions

None.
