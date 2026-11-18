# Student Journeys and Screen Inventory

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. Role context

- The student is 18-22. The phone is first, 360 px, low-end Android, mobile data.
- The load is daily during the placement.
- The pressure is the deadline, the time log, the weekly report, and the offer.
- The tech comfort is high, but the phone is low-end.
- The language is English.
- The student reads the own records and the published postings for the own program.
- The student does not read another student record.

## 2. User journeys

### J1 Find a posting

1. Open the Home.
2. Open the Postings.
3. Read the cards.
4. Open the posting detail.

The student sees the deadline and the slots on the card.
The success shows the posting and the apply action.

### J2 Apply

1. Open the posting.
2. Click "Apply".
3. Upload the resume and the cover letter.
4. Accept the consent.
5. Submit.

The student sees the two files and the consent.
The success shows "Application sent" and the application state.

### J3 Answer the offer

1. Open the Applications.
2. Open the application.
3. Read the offer and the deadline.
4. Accept or decline.

The student sees the deadline and the consequence.
The success names the answer and the next step.

### J4 Log the time

1. Open the Placement.
2. Open the time entry.
3. Enter the date, the start, the end, the break, and the task.
4. Save.

The student sees the hours add up.
The success shows the entry and the total.

### J5 Upload the report

1. Open the Placement.
2. Open the report upload.
3. Choose the week and the PDF.
4. Upload.

The student sees the week and the file.
The success shows "Report uploaded" and the queue.

### J6 Check the progress

1. Open the Progress.
2. Read the approved and the remaining minutes.

The student sees the hours and the evaluation.
The success shows the record.

### J7 Send a data request

1. Open the Own record.
2. Open the data request.
3. Choose the type and enter the details.
4. Send.

The student sees the request and the age.
The success shows "Request sent" and the admin queue.

### J8 Change the program

1. Open the Own record.
2. Open the program change.
3. Choose the new program and enter the reason.
4. Send.

The student sees the current program and the new one.
The success shows "Request sent" and the admin queue.

## 3. Screen inventory

| ID | Screen | Group | Main action |
| --- | --- | --- | --- |
| STU-SC-001 | Home | Home | Answer the next step |
| STU-SC-002 | Own record | Record | None |
| STU-SC-003 | Postings | Postings | Open |
| STU-SC-004 | Posting detail | Postings | Apply |
| STU-SC-005 | Apply form | Postings | Submit application |
| STU-SC-006 | Applications | Applications | Open |
| STU-SC-007 | Application detail | Applications | Accept or decline |
| STU-SC-008 | Placement detail | Placement | Log the time |
| STU-SC-009 | Time entry form | Placement | Save the entry |
| STU-SC-010 | Report upload | Placement | Upload report |
| STU-SC-011 | Announcements | Notices | None |
| STU-SC-012 | Progress | Placement | None |
| STU-SC-013 | Data request | Record | Send request |
| STU-SC-014 | Program change | Record | Send request |

## 4. Entry points

- The sign-in opens the Home.
- The bottom bar holds Home, Postings, Placement, Notices, and More.
- The More holds the record, the applications, the progress, the requests, and the account.
- The bell holds the notices.
- A deep link checks the student identity.

## 5. Parked items

- The transcript export. The first release shows the progress page (STU-DD-001).
- The full in-app inbox. The bell holds the notices.
- The chat with the employer. The portal holds the notices.
