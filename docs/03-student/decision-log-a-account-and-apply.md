# Student Decision Log, Part A

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## First decisions

### STU-D-001 Student purpose and success measure

ID: STU-D-001

Topic: Student purpose and success measure

Question asked: What purpose does the Student role serve, and how does the school measure success?

Decision: The student owns the search, the application, and the hour record for one placement. Success means a student who follows the steps reaches completion with no office visit.

Reason: A read-only student depends on staff for each step. An official grade sits outside the portal. The no-visit measure shows whether the portal carries the journey.

Alternatives considered: B, read status and upload files. C, own the placement choice and the grade.

Affects: BR-051, STU-WF-001

Source: none

Date: 2026-11-18

Status: Confirmed

### STU-D-002 Eligibility to apply

ID: STU-D-002

Topic: Eligibility to apply

Question asked: Which facts must hold before a student can apply?

Decision: Four facts open an application: an active term, one section course, the program OJT year, and no live placement. The program sets the OJT year. BS Civil Engineering is year 3. All other programs are year 4.

Reason: The rules already exist in other files. A term-only rule lets a fourth-year student take the OJT course. A free rule lets an application leave the term.

Alternatives considered: B, term and section course only. C, any time.

Affects: BR-052, XR-009

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-003 Application limit and withdrawal

ID: STU-D-003

Topic: Application limit and withdrawal

Question asked: How many applications can a student hold, and when can the student withdraw?

Decision: One active application for each posting and student. The student can withdraw before acceptance. A withdrawal frees the slot.

Reason: One application for each posting keeps the employer queue honest. Many applications flood the employer. One application for the term forces a choice too early.

Alternatives considered: B, many applications for one posting. C, one application for the term.

Affects: BR-053, STU-EC-004

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-004 The offer answer

ID: STU-D-004

Topic: The offer answer

Question asked: How does the student answer an offer?

Decision: The student accepts or declines. The employer extends the deadline once. An expired offer returns the application to the shortlist.

Reason: A deadline protects the slot. No deadline holds a slot with no end. An adviser decision puts the adviser in the employer seat.

Alternatives considered: B, no deadline. C, the adviser accepts.

Affects: BR-054, STU-EC-003

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-005 The application cap

ID: STU-D-005

Topic: The application cap

Question asked: Is there a cap on the open applications for one student?

Decision: No cap. Acceptance of one offer withdraws every other open application.

Reason: It keeps the search open and closes the collision. A fixed cap picks an arbitrary number. One application at a time stops a normal search.

Alternatives considered: B, three open applications. C, one open application.

Affects: BR-055, STU-EC-005

Source: none

Date: 2026-11-18

Status: Confirmed

### STU-D-006 The posting fields

ID: STU-D-006

Topic: The posting fields

Question asked: Which posting fields does the student see?

Decision: The title, the description, the company, the location, the work mode, the start date, the end date, the slots, and the application deadline.

Reason: It answers the student questions. A short list hides the work terms. Every company field shows evidence to applicants.

Alternatives considered: B, title and deadline. C, every company field.

Affects: BR-056, STU-OQ-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### STU-D-007 A second application

ID: STU-D-007

Topic: A second application

Question asked: Can a student apply again after a withdrawal?

Decision: The student can apply again to the same posting once. A second withdrawal blocks a third try.

Reason: It handles a misclick and stops a loop. No reapply punishes a mistake. Unlimited reapply lets one student block a posting.

Alternatives considered: B, no reapply. C, unlimited reapply.

Affects: BR-057, STU-OQ-003

Source: none

Date: 2026-11-18

Status: Confirmed

### STU-D-008 The student first password

ID: STU-D-008

Topic: The student first password

Question asked: How does a student account start, and what is the first password rule?

Decision: The student account starts from one email invitation link, the same path as the staff accounts. The student sets the first password.

Reason: The import needs one email, so the link reaches every student. A public password puts 500 accounts at risk. A random password needs a hand-off.

Alternatives considered: A, student ID plus `lcc`. C, a random password shown to the admin.

Affects: BR-058, BR-018, STU-OQ-005

Source: archive/decisions.md

Date: 2026-11-18

Status: Revised. Replaced by [STU-D-013](decision-log-b-hours-and-records.md#stu-d-013-the-first-sign-in-credential).

Revises: ADR-011 in the archive. That record sets the initial password to the student ID plus `lcc`. This decision replaces it.
