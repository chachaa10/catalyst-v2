# Admin Journeys and Screen Inventory

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. Role context

- The admin is the school's OJT coordinator. One or two people hold the role.
- The goal is to run the term, keep the records correct, clear the queues, and produce the reports.
- The device is a desktop. The phone is for a check, not the work.
- The load is daily at the term start and the term end, and weekly in between.
- The peak is 500 imported students, 25 screens, and 18 forms.
- The pressure is the term start, the CHED report, the data requests, and the failed notices.
- The tech comfort is moderate. The admin knows forms and tables.
- The language is English.
- The admin reads all records. The matrix still checks each action.
- The admin does not decide the evaluation or the completion. The admin reopens or overrides with a reason.

## 2. User journeys

### J1 Term setup

1. Open Setup > Terms.
2. Create the term.
3. Add the sections.
4. Add the section courses and the adviser.
5. Open Setup > Courses and set the OJT hours.
6. Add the holidays.
7. Set the term active.

The admin feels in control: the term state and the next step are visible.
The success shows "Active" on the term and on the Home.

### J2 Student import

1. Open People > Students.
2. Choose Import.
3. Download the template.
4. Upload the CSV.
5. Preview the rows and the errors.
6. Fix the file and upload again, or save the valid rows.
7. Select the rows and create the accounts.

The admin sees 18 of 20 rows, the 2 errors, and the fix.
The success names the created, skipped, and failed rows.

### J3 Company case

1. Open Companies.
2. Open the company.
3. Read the documents.
4. Open the Cases tab.
5. Assign the auditor.
6. Read the decision.
7. Approve or reject with a reason.

The admin sees the case age and the auditor.
The success shows the decision and the audit row.

### J4 Placement end

1. Open Records > Placements.
2. Open the placement.
3. Read the hours and the state.
4. End the placement with a reason.
5. Check the completion tab.

The admin sees the reason and the result.
The success shows the ended state and the notice to the student and the employer.

### J5 Report

1. Open Output > Reports.
2. Open a report.
3. Filter the rows.
4. Export.

The admin sees the row count and the last update.
The success starts the export and names the file.

### J6 Data request

1. Open Output > Data requests.
2. Open the request.
3. Read the type and the student.
4. Approve or reject with a reason and the action taken.

The admin sees the age and the action.
The success shows the decision and the audit row.

### J7 Failed notice

1. Open the Home.
2. Read the failed count.
3. Open the notice list.
4. Read the error.
5. Retry.

The admin sees the failure and the retry.
The success shows "Sent" and the count falls by one.

## 3. Screen inventory

| ID | Screen | Group | Main action |
| --- | --- | --- | --- |
| ADM-SC-001 | Home | Home | Open the oldest queue |
| ADM-SC-002 | Terms | Setup | Create a term |
| ADM-SC-003 | Term form | Setup | Save, set active, close |
| ADM-SC-004 | Sections | Setup | Create a section |
| ADM-SC-005 | Section form | Setup | Save |
| ADM-SC-006 | Section courses | Setup | Create a section course |
| ADM-SC-007 | Section course form | Setup | Save, change adviser |
| ADM-SC-008 | Holidays | Setup | Add or remove a date |
| ADM-SC-009 | Students | People | Import, select, create accounts |
| ADM-SC-010 | Student form | People | Save |
| ADM-SC-011 | Student import | People | Upload, preview, save |
| ADM-SC-012 | Staff accounts | People | Invite, deactivate |
| ADM-SC-013 | Staff invitation | People | Send |
| ADM-SC-014 | Permission matrix | People | Toggle, save |
| ADM-SC-015 | Companies | Companies | Open |
| ADM-SC-016 | Company detail | Companies | Approve, reject, suspend, reinstate |
| ADM-SC-017 | Memberships | Companies | Approve, reject, revoke |
| ADM-SC-018 | Verification cases | Companies | Assign, reassign, reopen |
| ADM-SC-019 | Placements | Records | End, move |
| ADM-SC-020 | Audit trail | Record | Filter |
| ADM-SC-021 | Reports hub | Output | Open, export |
| ADM-SC-022 | Report detail | Output | Filter, sort, export |
| ADM-SC-023 | Archive | Output | Filter, open |
| ADM-SC-024 | Data requests | Output | Approve, reject |
| ADM-SC-025 | Courses | Setup | Save the hours |

## 4. Entry points

- The sign-in opens the Home.
- The side nav holds six groups: Home, Setup, People, Companies, Records, Output.
- The bell holds the notices. It sits in the top bar at the right.
- The account menu holds Profile, Security, the theme switch, and the sign-out.
- A record opens the audit trail with the target filter.
- A deep link checks the permission and the record scope.

## 5. Parked items

- The school record edit screen. The setup command sets the name and the time zone (SYS-DD-017).
- The archive restore. The archive is read-only (SYS-DD-007).
- The print layout. The browser print works (A9).
- The XLSX import. The first release takes CSV only (ADM-DD-001).
