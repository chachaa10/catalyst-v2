# Student User Stories

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a story

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- A Tentative story waits for a decision now open.
- Each acceptance line is a test.

## 2. Story index

Account: STU-US-001 to STU-US-002.

Search and apply: STU-US-003 to STU-US-006.

Hours: STU-US-007 to STU-US-009.

Records: STU-US-010 to STU-US-012.

## 3. Stories

### STU-US-001 Sign in from the invitation email

As a student, I want to sign in from the invitation email, so that I reach my record with no office visit.

Acceptance: the email holds the link, the student ID, and the generated password. The link opens a first-sign-in page and holds no password. The student signs in with the student ID and the generated password. The student sets a new password. An expired link fails, and the admin sends a new invitation.

Affects: STU-D-013, STU-D-014, BR-065, BR-066, ADM-D-025. Status: Confirmed.

### STU-US-002 See the own record

As a student, I want to see my own record, so that I know the data the school holds.

Acceptance: the record shows the student ID, the name parts, the year level, the program, the section course, and the email. Another student record stays hidden.

Affects: BR-026, BR-007. Status: Confirmed.

### STU-US-003 Browse the postings

As a student, I want to browse the postings, so that I can choose a company.

Acceptance: the list shows the nine fields in BR-056. The list holds the own program and the active term. A closed term hides the list.

Affects: STU-D-006, BR-056. Status: Confirmed.

### STU-US-004 Apply to a posting

As a student, I want to apply to a posting, so that an employer can consider me.

Acceptance: the four eligibility facts hold (BR-052). One active application exists for the posting (BR-053). The application enters the submitted state. A blocked apply names the failed fact.

Affects: STU-D-002, STU-D-003, BR-052, BR-053. Status: Confirmed.

### STU-US-005 Withdraw an application

As a student, I want to withdraw an application, so that I can change my choice before an offer.

Acceptance: the action works before acceptance only (BR-053). The slot frees. One reapply is allowed (BR-057). A second withdrawal blocks a third try.

Affects: STU-D-003, STU-D-007, BR-053, BR-057. Status: Confirmed.

### STU-US-006 Answer an offer

As a student, I want to answer an offer, so that the placement can start.

Acceptance: the student accepts or declines. Acceptance withdraws every other open application (BR-055). A decline frees the slot. The deadline sets the last day.

Affects: STU-D-004, STU-D-005, BR-054, BR-055. Status: Confirmed.

### STU-US-007 Log a time entry

As a student, I want to log a time entry, so that my hours reach the employer.

Acceptance: the entry holds a date, a start time, an end time, a break, and a task. No overlap exists. One day holds at most 16 hours (BR-060).

Affects: STU-D-009, BR-059, BR-060. Status: Confirmed.

### STU-US-008 Upload the weekly report

As a student, I want to upload the weekly report, so that the adviser can approve the week.

Acceptance: the upload holds one file for one week. The window opens on Monday and closes on the next Sunday (BR-061). A late upload shows as late.

Affects: STU-D-010, BR-061, BR-035. Status: Confirmed.

### STU-US-009 Read the own progress

As a student, I want to see my progress, so that I know the hours that remain.

Acceptance: the page shows the approved minutes, the course total, and the remaining minutes. The page shows the own placement only.

Affects: BR-005, BR-042. Status: Confirmed.

### STU-US-010 Read the announcements

As a student, I want to read the announcements, so that I do not miss a message from my adviser.

Acceptance: the list shows the announcements from the adviser of record. An expired announcement hides. Each announcement shows its title, its body, and its date.

Affects: ADV-D-016, ADV-D-017, ADV-D-019, BR-047, BR-050. Status: Confirmed.

### STU-US-011 Submit a data subject request

As a student, I want to submit a data subject request, so that I can see or correct my data.

Acceptance: the form holds a type and the details. The request covers the student record, the applications, the hours, and the reports (BR-062). The admin decides.

Affects: STU-D-011, BR-062. Status: Confirmed.

### STU-US-012 Ask for a program change

As a student, I want to ask for a program change, so that my record matches my course.

Acceptance: the request states the new program. A live placement blocks the change (BR-063). The admin creates the new record and the new enrollment.

Affects: STU-D-012, BR-063. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- 12 stories cover the confirmed decisions.
- All 12 stories carry the Confirmed status.
