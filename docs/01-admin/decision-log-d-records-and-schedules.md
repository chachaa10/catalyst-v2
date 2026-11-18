# Admin Decision Log, Part D

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## Decisions D-025 to D-037

### ADM-D-025 Staged student accounts

ID: ADM-D-025

Topic: Staged student accounts

Question asked: Does the import create the student account, or does the admin create the account in a second step?

Decision: The import creates the student record and the enrollment, with no account. The admin selects one or more rows and creates the accounts in one action. The action sends one invitation email for each student. The admin can run the action again for a student who did not receive the email.

Reason: The admin reviews the imported data before an account exists. The checklist keeps the bulk benefit. A second action keeps one clear account path.

Alternatives considered: B, the import creates the account. C, the admin creates each student by hand.

Affects: ADM-D-011, ADM-US-008, ADM-US-027, XR-017, BR-064

Source: none

Date: 2026-11-18

Status: Confirmed

Revises: ADM-D-011. That decision creates the account inside the import.

### ADM-D-026 The student ID format

ID: ADM-D-026

Topic: The student ID format

Question asked: What format does a student ID use?

Decision: The student ID holds eight digits and no letters. The value stays unique. The student ID is the sign-in name.

Reason: It matches the archive and keeps a simple import check. Free text accepts a typo. An email as the ID changes when the email changes.

Alternatives considered: B, free text. C, the email.

Affects: BR-093, ADM-OQ-011

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-027 Where the evidence lives

ID: ADM-D-027

Topic: Where the evidence lives

Question asked: Does a company file sit on the company record or on the case?

Decision: One file record sits on the company. The case points to the same file. A new case reuses the current file.

Reason: One file and one place, so no copy can disagree. A copy on each side duplicates the record. A case-only file loses the company record of the licence.

Alternatives considered: B, two copies. C, the case only.

Affects: BR-096, XR-018

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-028 The sensitive read

ID: ADM-D-028

Topic: The sensitive read

Question asked: Does the admin give a reason before a sensitive read?

Decision: A read needs no reason. The audit row records the actor, the target, and the time.

Reason: Reads are frequent. The actor and the time give the trail. A reason on each read adds friction. A reason on a download splits one rule into two.

Alternatives considered: B, a reason on each read. C, a reason on a download.

Affects: BR-097, ADM-OQ-003

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-029 The re-import with a live placement

ID: ADM-D-029

Topic: The re-import with a live placement

Question asked: Does the import move a student who holds a live placement?

Decision: The import refuses the row while the student holds a live placement. The admin moves or ends the placement first.

Reason: It keeps one section course and one adviser. A move splits the record. An end without a reason loses the trail.

Alternatives considered: B, move the enrollment. C, end the placement.

Affects: BR-098, ADM-OQ-004

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-030 The suspension with an open offer

ID: ADM-D-030

Topic: The suspension with an open offer

Question asked: Does a suspension cancel an open offer and an open application?

Decision: The suspension cancels an open offer and an open application. The student sees the reason.

Reason: A student must not start at a suspended company. A live offer sends the student into a blocked company. A hold leaves the student with no date.

Alternatives considered: A, leave the offer. C, hold the offer.

Affects: BR-099, BR-023, ADM-OQ-010

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-031 The deactivation effects

ID: ADM-D-031

Topic: The deactivation effects

Question asked: What happens to open work when the admin deactivates an account?

Decision: A deactivation ends a live placement with a reason, withdraws open applications, and cancels an open offer.

Reason: It leaves no record with no actor. A sign-in block leaves orphan work. A per-case choice adds one more decision.

Alternatives considered: B, a sign-in block. C, a per-case choice.

Affects: BR-100, XR-019

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-032 The hours across placements

ID: ADM-D-032

Topic: The hours across placements

Question asked: Do the approved hours sum across placements in one term?

Decision: The course total sums the approved hours of every placement in the term. A completed placement keeps its hours.

Reason: It counts the real work in the term. The current placement alone loses the hours from an ended placement. A move shifts evidence between records.

Alternatives considered: B, the current placement only. C, move the hours.

Affects: BR-101, XR-011

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-033 The notification record

ID: ADM-D-033

Topic: The notification record

Question asked: Which notification record and channel does the plan keep?

Decision: The system keeps one row for each notice, with the recipient, the template, the status, and the sent time. The plan drops the read time.

Reason: It matches the email channel and the announcement board. A read time adds an inbox that the scope excludes. No record loses the delivery trail.

Alternatives considered: B, keep the read time. C, no record.

Affects: BR-102, XR-016

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-034 The student evaluation view

ID: ADM-D-034

Topic: The student evaluation view

Question asked: When does the student see the two evaluations?

Decision: The student sees both evaluations after both submit. The scores show with the comments.

Reason: Feedback arrives at the right time. A view after completion delays the result. No view hides the result from the student.

Alternatives considered: B, after completion. C, no view.

Affects: BR-103, XR-020

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-035 The notice lists

ID: ADM-D-035

Topic: The notice lists

Question asked: Which notices do the student and the employer receive?

Decision: The student receives six notices: an application change, an offer, an offer reminder, a time entry decision, a report decision, and a completion. The employer receives six notices: a new application, an offer answer, a time entry, a report, a completion, and an account decision.

Reason: Each notice follows a state change that the role must act on. The lists match the email channel and the desk work.

Alternatives considered: one daily digest for each role. One notice for each role.

Affects: BR-106, BR-107

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-036 The retention and the completion form

ID: ADM-D-036

Topic: The retention and the completion form

Question asked: Which records archive, and what does the completion form hold?

Decision: A placement, its documents, its evaluations, and its reports archive one year after the placement end. The completion form holds the student, the company, the course, the hours, the two summaries, the two names, and the two dates.

Reason: The archive follows the audit rule. The form holds the evidence that the school needs.

Alternatives considered: keep the records forever. A form with the scores only.

Affects: BR-104, BR-105

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-037 One OJT course

ID: ADM-D-037

Topic: One OJT course

Question asked: Does each program hold one OJT course or two?

Decision: Each program holds one OJT course. The code is OJT. The name is On-the-Job Training. The program sets the OJT year. BS Civil Engineering is year 3. All other programs are year 4.

The course holds the default hours. The admin edits the hours. No OJT1 and no OJT2 exist.

Reason: The school runs one OJT for each program. The program already sets the year. A second course adds a level that the school does not use.

Alternatives considered: B, two courses named OJT1 and OJT2. C, the admin picks the year for each course.

Affects: BR-011, BR-012, ADM-D-008, STU-D-002, XR-009

Source: none

Date: 2026-11-18

Status: Confirmed

Revises: ADM-D-008. That decision splits the course into OJT1 and OJT2.
