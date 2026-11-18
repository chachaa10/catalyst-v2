# Admin Edge Case Handling

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. How to read an edge case

- A case holds a trigger, the effect, the system action, and the recovery.
- The system action is automatic.
- The recovery names the person who acts.

## 2. Edge case index

| ID | Case | Status |
| --- | --- | --- |
| ADM-EH-001 | The invitation expires | Covered |
| ADM-EH-002 | An adviser leaves mid-term | Covered |
| ADM-EH-003 | The term closes with hours short | Covered |
| ADM-EH-004 | A row holds a duplicate student ID | Covered |
| ADM-EH-005 | A re-import meets a live placement | Covered |
| ADM-EH-006 | Both admins lose access | Covered |
| ADM-EH-007 | The employer switches company | Covered |
| ADM-EH-008 | Two accounts name the same company | Covered |
| ADM-EH-009 | A suspension meets an open offer | Covered |
| ADM-EH-010 | The term ends with an unassigned case | Covered |
| ADM-EH-011 | The import file is wrong | Covered |
| ADM-EH-012 | Two admins edit the same record | Covered |
| ADM-EH-013 | The hours change with live placements | Covered |

## 3. Edge case detail

### ADM-EH-001 The invitation expires

Trigger: The person opens the link after 48 hours.
Effect: The link expired. The account stays invited.
System: Shows "The link expired. Ask the admin for a new invitation."

Recovery: The admin sends a new invitation. The old token stops.
Traces to: BR-018, ADM-EC-001.

### ADM-EH-002 An adviser leaves mid-term

Trigger: An adviser holds live placements and leaves the school.
Effect: The placement holds an adviser who cannot act.
System: The placement shows the adviser as inactive. The queue keeps the week.

Recovery: The admin moves each placement to a new adviser with a reason. The audit row holds both advisers.
Traces to: BR-015, ADM-EC-002.

### ADM-EH-003 The term closes with hours short

Trigger: The term closes and a student holds short hours.
Effect: The student cannot start a new placement in the closed term.
System: The placement keeps the hours, the reports, the evaluation, and the completion.

Recovery: The student logs the missing hours. The employer approves them. The adviser decides the report.
Traces to: BR-014, ADM-EC-003.

### ADM-EH-004 A row holds a duplicate student ID

Trigger: Two import rows carry the same student ID.
Effect: The second row fails.
System: The preview shows "This student ID already exists" on the row. The save skips the row.

Recovery: The admin fixes the row and imports again.
Traces to: BR-016, ADM-EC-004.

### ADM-EH-005 A re-import meets a live placement

Trigger: A second import assigns a new section course to a student with a live placement.
Effect: The placement keeps the old section course and the old adviser.
System: The preview shows "The student holds a live placement." The save skips the row.

Recovery: The admin moves or ends the placement first.
Traces to: BR-098, ADM-EC-005.

### ADM-EH-006 Both admins lose access

Trigger: Neither admin can sign in.
Effect: No admin action is possible.
System: The sign-in page shows the support contact.

Recovery: The school runs the setup command. The command resets one named admin. It refuses while an active admin can sign in.
Traces to: BR-004, ADM-EC-006.

### ADM-EH-007 The employer switches company

Trigger: The employer activates a membership in a second company.
Effect: The first company loses the hours approver.
System: The save blocks while a live placement exists. The screen names the placement.

Recovery: The admin ends the placement first. The employer switches.
Traces to: BR-021, BR-078, ADM-EC-007.

### ADM-EH-008 Two accounts name the same company

Trigger: A new company matches an existing name and address.
Effect: The second account blocks.
System: The form shows "This company already exists. Ask to join it."

Recovery: The employer asks to join the existing company. The admin decides the membership.
Traces to: BR-024, ADM-EC-008.

### ADM-EH-009 A suspension meets an open offer

Trigger: The admin suspends a company with an open offer or application.
Effect: New work stops. The open record must close.
System: The suspension cancels the open offer and the open application. The student sees the reason.

Recovery: The employer completes the evidence and the admin reinstates the company.
Traces to: BR-099, ADM-EC-009.

### ADM-EH-010 The term ends with an unassigned case

Trigger: The term ends and a submitted case holds no auditor.
Effect: The case has no decision and no valid accreditation.
System: The case state becomes closed_unapproved.

Recovery: The employer opens a new case for the next term.
Traces to: BR-090.

### ADM-EH-011 The import file is wrong

Trigger: The header misses a column or the file is not a CSV.
Effect: The import stops before the save.
System: The preview shows "The header does not match the template." The save is disabled.

Recovery: The admin downloads the template and fixes the file.
Traces to: ADM-US-008.

### ADM-EH-012 Two admins edit the same record

Trigger: Two admins open the same record and save.
Effect: The second save can overwrite the first.
System: The record holds a version. The second save checks the version and blocks with "The record changed. Reload it."

Recovery: The second admin reloads and re-applies the change. The audit holds both rows.
Traces to: BR-029.

### ADM-EH-013 The hours change with live placements

Trigger: The admin changes the OJT hours while a placement is live.
Effect: The live placement keeps the hours it copied at creation. New placements use the new value.
System: The form shows the live placement count. The save writes the audit row.

Recovery: None. The live placement keeps its record.
Traces to: BR-012, BR-104.
