# Student Edge Cases

Role: Student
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
| [STU-EC-001](#stu-ec-001-the-student-has-no-email) | The student has no email | Covered |
| [STU-EC-002](#stu-ec-002-a-live-placement-blocks-a-new-application) | A live placement blocks a new application | Covered |
| [STU-EC-003](#stu-ec-003-the-offer-expires) | The offer expires | Covered |
| [STU-EC-004](#stu-ec-004-the-student-withdraws-after-acceptance) | The student withdraws after acceptance | Covered |
| [STU-EC-005](#stu-ec-005-two-offers-arrive-at-once) | Two offers arrive at once | Covered |
| [STU-EC-006](#stu-ec-006-the-student-changes-program) | The student changes program | Covered |
| [STU-EC-007](#stu-ec-007-the-report-arrives-late) | The report arrives late | Covered |
| [STU-EC-008](#stu-ec-008-two-entries-overlap) | Two entries overlap | Covered |
| [STU-EC-009](#stu-ec-009-a-day-passes-sixteen-hours) | A day passes sixteen hours | Covered |
| [STU-EC-010](#stu-ec-010-the-invitation-email-does-not-arrive) | The invitation email does not arrive | Covered |

## 3. Edge cases

### STU-EC-001 The student has no email

Trigger: A student account holds no email.

Effect: The notice cannot reach the student.

Rule: BR-008 makes one email a needed field at import.

Recovery: The import fails the row until the school supplies one email.

Status: Covered.

Affects: BR-008, ADM-D-006.

### STU-EC-002 A live placement blocks a new application

Trigger: The student holds a live placement and opens a posting.

Effect: The apply action is blocked.

Rule: BR-052 needs no live placement.

Recovery: The admin ends the placement first (ADM-D-019).

Status: Covered.

Affects: BR-052, ADM-D-019.

### STU-EC-003 The offer expires

Trigger: The student answers after the deadline.

Effect: The offer is closed.

Rule: BR-054 returns the application to the shortlist.

Recovery: The employer sends a new offer.

Status: Covered.

Affects: BR-054.

### STU-EC-004 The student withdraws after acceptance

Trigger: The student tries to withdraw after the offer is accepted.

Effect: The action is blocked.

Rule: BR-053 allows a withdrawal before acceptance only.

Recovery: The admin ends the placement with a reason (ADM-D-019).

Status: Covered.

Affects: BR-053, ADM-D-019.

### STU-EC-005 Two offers arrive at once

Trigger: The student holds two offers with two deadlines.

Effect: Acceptance of one must close the other.

Rule: BR-055 withdraws every other open application on acceptance.

Recovery: The system closes the other applications.

Status: Covered.

Affects: BR-053.

### STU-EC-006 The student changes program

Trigger: The student moves to another program.

Effect: The section course and the placement may not match the new program.

Rule: STU-D-012 creates a new record and a new enrollment.

Recovery: The admin creates the new record after the live placement ends.

Status: Covered.

Affects: BR-052.

### STU-EC-007 The report arrives late

Trigger: The student uploads the weekly report after the window.

Effect: The report shows as late.

Rule: BR-061 keeps the late upload open and marks it late.

Recovery: The adviser decides the late report.

Status: Covered.

Affects: BR-061.

### STU-EC-008 Two entries overlap

Trigger: A new entry overlaps an existing entry.

Effect: The save is blocked.

Rule: BR-059 blocks an overlap.

Recovery: The student corrects the time.

Status: Covered.

Affects: BR-059.

### STU-EC-009 A day passes sixteen hours

Trigger: The entries for one day pass 16 hours.

Effect: The save is blocked.

Rule: BR-060 caps one day at 16 hours.

Recovery: The student corrects the entry.

Status: Covered.

Affects: BR-060.

### STU-EC-010 The invitation email does not arrive

Trigger: The student email is wrong or the mail fails.

Effect: The student cannot sign in.

Rule: ADM-D-025 lets the admin run the action again.

Recovery: The admin corrects the email and sends a new invitation.

Status: Covered.

Affects: ADM-D-025, BR-066.

## 4. Coverage check against the workflows

- STU-WF-001 covers the missing email, the live placement, the expired offer, and the late withdrawal.
- STU-WF-002 covers the late report, the overlap, the long day, and the missing week.
- The sign-in path covers the missing invitation email (ADM-D-025).
- STU-WF-001 does not cover a file scan failure or a company suspension.

## 5. Open questions

None.
