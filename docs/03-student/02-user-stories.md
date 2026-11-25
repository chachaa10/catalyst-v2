# Student User Stories

Role: Student
Last updated: 2026-11-25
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

Placement request, clearance, and completion: STU-US-013 to STU-US-017.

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

Acceptance:
- The student can respond before the offer deadline or decline the offer.
- Accepting the offer withdraws other open applications (BR-055). The adviser still clears the initial folder before the student can start.

- A decline frees the slot.


Affects: STU-D-004, STU-D-005, BR-054, BR-055. Status: Confirmed.

### STU-US-007 Keep a private journal

As a student, I want to keep daily notes so I can draft a WAR from them.

Acceptance: only the student can read, edit, or delete their notes. The student can copy selected notes into a WAR draft. Notes do not count as hours.

Affects: STU-WF-002. Status: Confirmed.


### STU-US-008 Upload the weekly report

As a student, I want to upload the weekly report, so that the adviser can approve the week.

Acceptance: the student downloads the WAR, gets the supervisor’s signature, and uploads the signed copy. Several weeks can arrive together. There is no weekly upload deadline.

Affects: STU-WF-002, ADV-WF-001. Status: Confirmed.


### STU-US-009 Read the own progress

As a student, I want to see my progress, so that I know the hours that remain.

Acceptance:
- The page shows counted hours, course hours, and hours still needed.
- The student sees only their own records.
- The week detail shows why submitted hours do not count and who acts next.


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

### STU-US-013 Request a placement at a company I found

As a student, I want to submit company details, so that the school can check a company I found outside Catalyst.

Acceptance: the student brings the company details and signed acceptance form to the adviser. No Employer account or portal offer is necessary. The adviser checks the initial folder.


Affects: STU-D-016, STU-WF-003. Status: Confirmed.

### STU-US-014 Complete the placement clearance checklist

As a student, I want to see which documents I still need, so that I know when I can start.

Acceptance: both routes use the same folder check. The folder includes the sealed MOA and SCR and signed acceptance form. The adviser gives a reason when they return the full set. The student cannot start before adviser clearance.


Affects: STU-D-016, STU-WF-003. Status: Confirmed.

### STU-US-015 Cancel a company selection before clearance

As a student, I want to cancel a selection before clearance, so that I can find another company if the first one cannot host me.

Acceptance: the student can cancel without an override and resume the search. The old record stays. Any reserved slot becomes free. A placement that already started uses the formal end process instead.

Affects: STU-D-016, STU-WF-003. Status: Confirmed.

### STU-US-016 Use signed forms without an Employer account

As a student, I want to use signed WARs and the PEF even if my supervisor has no account.

Acceptance: the adviser checks signed WARs to record hours. After the hours target, the adviser signs the PEF first. The supervisor evaluates and signs it. The student includes it in the final report.

Affects: STU-WF-002, STU-WF-004. Status: Confirmed.


### STU-US-017 Check my OJT completion

As a student, I want to see what still blocks completion, so that I know who acts next.

Acceptance: the student sees recorded hours, hours still needed, and the Narrative Report status. OJT ends only when the adviser accepts the report. The official grade stays outside Catalyst.


Affects: STU-D-016, STU-WF-004. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- Stories 1 to 12 trace to the earlier decisions.
- Stories 13 to 17 cover the Student workflow decisions in STU-D-016.
