# Student Edge Case Handling

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. How to read an edge case

- A case holds a trigger, the effect, the system action, and the recovery.
- The system action is automatic.
- The recovery names the person who acts.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| STU-EH-001 | The student has no email | Covered |
| STU-EH-002 | A live placement blocks a new application | Covered |
| STU-EH-003 | The offer expires | Covered |
| STU-EH-004 | The student withdraws after acceptance | Covered |
| STU-EH-005 | Two offers arrive at once | Covered |
| STU-EH-006 | The student changes program | Covered |
| STU-EH-007 | The report arrives late | Covered |
| STU-EH-008 | Two entries overlap | Covered |
| STU-EH-009 | A day passes sixteen hours | Covered |
| STU-EH-010 | The invitation email does not arrive | Covered |
| STU-EH-011 | The upload connection drops | Covered |
| STU-EH-012 | Two devices log the same day | Covered |

## 3. Edge case detail

### STU-EH-001 The student has no email

Trigger: A student record holds no email.
Effect: The notice cannot reach the student.
System: The import fails the row with "Enter a valid email."

Recovery: The admin corrects the email and imports again.
Traces to: BR-008, STU-EC-001.

### STU-EH-002 A live placement blocks a new application

Trigger: The student holds a live placement and opens a posting.
Effect: The apply action is blocked.
System: The button is disabled. The reason names the placement.

Recovery: The admin ends the placement.
Traces to: BR-052, STU-EC-002.

### STU-EH-003 The offer expires

Trigger: The student answers after the deadline.
Effect: The offer is closed.
System: The offer state becomes expired. The application returns to the shortlist.

Recovery: The employer sends a new offer.
Traces to: BR-054, STU-EC-003.

### STU-EH-004 The student withdraws after acceptance

Trigger: The student tries to withdraw after the offer is accepted.
Effect: The action is blocked.
System: The withdraw control is hidden.

Recovery: The admin ends the placement with a reason.
Traces to: BR-053, STU-EC-004.

### STU-EH-005 Two offers arrive at once

Trigger: The student holds two offers with two deadlines.
Effect: Acceptance of one must close the other.
System: Acceptance withdraws every other open application.

Recovery: The system closes the other applications. The student gets the notices.
Traces to: BR-055, STU-EC-005.

### STU-EH-006 The student changes program

Trigger: The student asks for another program.
Effect: The section course and the placement may not match the new program.
System: The request waits while a live placement exists.

Recovery: The admin creates the new record and the new enrollment after the placement ends.
Traces to: BR-063, STU-EC-006.

### STU-EH-007 The report arrives late

Trigger: The student uploads after the window.
Effect: The report shows as late.
System: The report keeps the late flag. The adviser can still decide.

Recovery: The adviser decides the late report.
Traces to: BR-061, STU-EC-007.

### STU-EH-008 Two entries overlap

Trigger: A new entry overlaps an existing entry.
Effect: The save is blocked.
System: The form shows "The entry overlaps another entry."

Recovery: The student corrects the time.
Traces to: BR-059, STU-EC-008.

### STU-EH-009 A day passes sixteen hours

Trigger: The entries for one day pass 16 hours.
Effect: The save is blocked.
System: The form shows "The day passes 16 hours."

Recovery: The student corrects the entry.
Traces to: BR-060, STU-EC-009.

### STU-EH-010 The invitation email does not arrive

Trigger: The student email is wrong or the mail fails.
Effect: The student cannot sign in.
System: The admin sees the failed notice count.

Recovery: The admin corrects the email and sends a new invitation. The new password replaces the old one.
Traces to: BR-066, STU-EC-010.

### STU-EH-011 The upload connection drops

Trigger: The connection drops during a file upload.
Effect: The store holds no complete file.
System: No file row is linked. The screen shows "The upload failed. Try again."

Recovery: The student uploads again.
Traces to: A7, SYS-DD-011.

### STU-EH-012 Two devices log the same day

Trigger: The student logs an entry on two devices.
Effect: The second entry can overlap the first.
System: The overlap check reads the saved entries. The second save blocks.

Recovery: The student corrects the second entry.
Traces to: BR-059.
