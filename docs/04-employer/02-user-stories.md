# Employer User Stories

Role: Employer
Last updated: 2026-11-25
Status: Confirmed

Use the [LCC OJT workflow](../shared/lcc-ojt-workflow.md) for current recruiting and supervisor work. The earlier accreditation, time-entry, evaluation, and completion stories do not apply to this release.

## 1. How to read a story

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- A Tentative story rests on the archive alone.
- Each acceptance line is a test.

## 2. Story index

Company: EMP-US-001 to EMP-US-005.

Posting: EMP-US-006 to EMP-US-009.

Applications: EMP-US-010 to EMP-US-013.

Placement: EMP-US-014 to EMP-US-017.

Registration review, response, and staff changes: EMP-US-018 to EMP-US-021.

## 3. Stories

### EMP-US-001 Register the employer account

As an employer, I want to register an account, so that I can act for my company.

Acceptance: the form holds a name, an email, and a password. The email stays unique. The account waits for the admin approval before the first use.

Affects: EMP-D-002, EMP-D-011, BR-080. Status: Confirmed.

### EMP-US-002 Create a company

As an employer, I want to create a company, so that the school can review it.

Acceptance:
- The form keeps the existing company fields (BR-072).
- The system blocks a duplicate name and address (BR-024).
- A new company needs proof of registration for the auditor to check.

Affects: EMP-D-005, BR-072, BR-073, BR-024. Status: Confirmed.

### EMP-US-003 Join an existing company

As an employer, I want to join an existing company, so that I act for a company the school knows.

Acceptance: the employer finds the company in a list. The join request enters pending. The admin approves or rejects it with a reason. One employer holds one active company (BR-021).

Affects: EMP-D-002, BR-021, BR-068. Status: Confirmed.

### EMP-US-004 Upload a company document

As an employer, I want to upload the company evidence, so that the auditor can decide it.

Acceptance: the upload accepts a PDF, JPG, or PNG of at most 10 MB (BR-076). The system scans the file. A download waits for a clean scan.

Affects: EMP-D-003, EMP-D-007, BR-069, BR-076. Status: Confirmed.

### EMP-US-005 Open an accreditation case

As an employer, I want to open an accreditation case, so that the school verifies the company for one program and term.

Acceptance:
- The case holds one company, program, and term.
- The company submits the licence and MOA. The case references the existing proof of registration.
- The auditor decides accreditation separately.

Affects: EMP-D-003, ADM-D-002, BR-069. Status: Confirmed.

### EMP-US-006 Create a posting draft

As an employer, I want to create a posting draft, so that I can prepare the opening.

Acceptance: the form holds the nine fields (BR-074). The slots start at 1 (BR-075). The draft stays hidden from students.

Affects: EMP-D-006, BR-074, BR-075. Status: Confirmed.

### EMP-US-007 Publish a posting

As an employer, I want to publish the posting, so that students can apply.

Acceptance:
- The company holds verified registration and the representative holds approved access.
- Where school policy allows conditional recruitment, a posting shows the current MOA or accreditation gap.
- Conditional recruitment does not clear a student to start (AUD-D-011).

Affects: EMP-D-004, EMP-D-003, BR-070. Status: Confirmed.

### EMP-US-008 Edit a posting before the first application

As an employer, I want to edit the posting before the first application, so that I can fix the terms.

Acceptance: the edit works while no application exists. The audit row holds the change. After the first application, the edit is blocked (BR-071).

Affects: EMP-D-004, BR-071. Status: Confirmed.

### EMP-US-009 Close and reopen a posting

As an employer, I want to close and reopen a posting, so that the queue stays honest.

Acceptance: the close needs a reason. A closed posting takes no new application. A reopen works before the deadline.

Affects: EMP-D-004, BR-071. Status: Confirmed.

### EMP-US-010 Review an application

As an employer, I want to review an application, so that I can choose a student.

Acceptance: the employer reads the application, resume, and signed endorsement letter for its own postings (BR-077). The employer can review the application and give a decision.

Affects: EMP-D-008, BR-077. Status: Confirmed.

### EMP-US-011 Record an interview

As an employer, I want to record an interview, so that the case has a note.

Acceptance: the record holds a date, a time, a mode, a location, and a note. The application moves to interview. The employer can reschedule with a new time.

Affects: EMP-D-013, BR-082. Status: Confirmed.

### EMP-US-012 Send an offer

As an employer, I want to send an offer, so that the student can accept.

Acceptance:
- The offer holds a deadline. One open offer exists for each application.
- An eligible company that does not yet meet the MOA and accreditation checks can send a conditional offer where school policy allows it.
- The offer shows the current gap. The student can respond without closing other applications (AUD-D-011).

Affects: STU-D-004, BR-054. Status: Confirmed.

Draft: the default deadline of five working days comes from the archive.

### EMP-US-013 Withdraw an offer

As an employer, I want to withdraw an offer with a reason, so that the student knows.

Acceptance: the withdrawal works before acceptance. The form holds a reason. The application returns to the shortlist.

Affects: EMP-D-014, STU-D-004, BR-083. Status: Confirmed.

### EMP-US-014 Approve a time entry

As an employer, I want to approve a time entry, so that the hours count.

Acceptance: the employer sees the own placements. The decision is approve or reject. A reject needs a reason. The student sees the reason (BR-059).

Affects: EMP-D-001, BR-059. Status: Confirmed.

### EMP-US-015 Comment on a weekly report

As an employer, I want to comment on the weekly report, so that the adviser sees the work view.

Acceptance: the comment is optional (BR-034). The employer reads the report of the own placement. The comment stays visible to the adviser and the student.

Affects: EMP-D-001, BR-034. Status: Confirmed.

### EMP-US-016 Submit an evaluation

As an employer, I want to submit an evaluation, so that the completion can start.

Acceptance: the form holds five criteria on a 1 to 5 scale (BR-040). One evaluation exists for each placement. The evaluation locks after submission.

Affects: ADV-D-009, BR-040. Status: Confirmed.

### EMP-US-017 Confirm completion

As an employer, I want to confirm completion, so that the adviser can confirm.

Acceptance: the employer confirms first (BR-041). The action needs both evaluations. The confirmation records the employer and the time.

Affects: ADV-D-010, BR-041. Status: Confirmed.

### EMP-US-018 Submit proof of registration

As an Employer representative, I want to verify the company before it has a MOA.

Acceptance:
- The company submits proof of registration based on the organization type.
- The auditor can check the proof before an accreditation case exists.
- The result does not grant membership, MOA approval, or accreditation.

Affects: EMP-D-015, EMP-WF-001. Status: Confirmed.

### EMP-US-019 Give the first useful response

As an Employer representative, I want to see which students still need an answer.

Acceptance:
- An interview, offer, rejection, or dated next step meets the response target. Opening the application does not.
- After five school days without a useful response, the system reminds the employer and shows the delay to the student.
- The application stays open.

Affects: EMP-D-017, EMP-WF-003. Status: Confirmed.

### EMP-US-020 Sign the company acceptance form

As an Employer representative, I want to give the student a signed form for clearance.

Acceptance:
- The student submits the form. The portal offer does not replace it.
- For a placement request, the company answers outside Catalyst.
- Work waits for adviser clearance.

Affects: EMP-D-017, STU-D-016, EMP-WF-003. Status: Confirmed.

### EMP-US-021 Continue company work after a staff change

As an Employer representative, I want to keep company work open when a colleague leaves.

Acceptance:
- A second named representative can act through a separate access approval. The departing person loses access at once.
- The company retains its records and each decision keeps its named actor.
- If the company loses its last representative, new hiring pauses. Existing records and deadlines stay.
- If the company can still host, live placements stay open. The adviser can record signed company proof.

Affects: EMP-D-016, EMP-WF-005. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- 17 stories cover the confirmed decisions.
- All 17 stories carry the Confirmed status.
