# Admin User Stories

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

Use [ADM-D-038](decision-log.md#adm-d-038-school-setup-and-access) for the current Admin scope. The older company approval, verification reopen, evaluation reopen, and completion override stories do not apply to this release. The adviser owns the program hours target (ADM-D-039).

## 1. How to read a story

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- A Tentative story rests on the archive alone. It drops without a school answer.
- Each acceptance line is a test.

## 2. Story index

Term and section: ADM-US-001 to ADM-US-006.

Student records: ADM-US-007 to ADM-US-009, and ADM-US-027.

Accounts: ADM-US-010 to ADM-US-013.

Companies: ADM-US-014 to ADM-US-016, and ADM-US-028.

Permission and overrides: ADM-US-017 to ADM-US-022.

Records and notices: ADM-US-023 to ADM-US-026.

## 3. Stories

### ADM-US-001 Create a term

As an admin, I want to create a term, so that the school can prepare one academic period.

Acceptance: the form holds a code, a name, a start date, and an end date. The new term starts in the planned state. A start date after the end date fails.

Affects: ADM-D-013, BR-019, ADM-WF-001. Status: Confirmed.

### ADM-US-002 Create a section

As an admin, I want to create a section with a code and a year level, so that the students sit in one class group.

Acceptance: the form holds a section code, a program, a term, and a year level. The code holds the program code, the year level, and the section letter. The system stores the year level on the section.

Affects: ADM-D-007, BR-009, BR-010.

### ADM-US-003 Add a section course

As an admin, I want to add a section course with one course and one adviser, so that each section has an adviser.

Acceptance: the section supplies the program and the term. The section course holds one practicum course and one adviser. One adviser can hold many section courses.

Affects: ADM-WF-001, BR-009.

### ADM-US-004 Set a term state

As an admin, I want to set a term to active and later to closed, so that the school opens and closes the work period.

Acceptance: a second active term is blocked. A closed term blocks a new posting, a new application, and a new placement. A placement that started in the term keeps hours, reports, evaluations, and completion.

Affects: ADM-D-009, ADM-D-013, BR-013, BR-014, BR-019.

### ADM-US-005 Change the section course adviser

As an admin, I want to change the adviser of a section course, so that a new adviser serves the next placements.

Acceptance: the change applies to new placements only. A live placement keeps the adviser of record. The change writes an audit row.

Affects: ADM-D-010, BR-015.

### ADM-US-006 Move one placement

As an admin, I want to move one placement to a new adviser, so that a student keeps an adviser when the old one leaves.

Acceptance: the form holds the placement, the new adviser, and a reason. The panel shows the old adviser and the new adviser. The audit row holds both advisers and the reason.

Affects: ADM-D-010, BR-015, BR-029.

### ADM-US-007 Create a student record

As an admin, I want to create one student record, so that one student can sign in and apply.

Acceptance: the form holds the nine fields. The middle name and the extension name can stay empty. The student ID and the email each stay unique.

Affects: ADM-D-006, ADM-D-020, BR-026.

### ADM-US-008 Import students

As an admin, I want to import students from a file, so that a whole class gets a record without one form for each student.

Acceptance: the file holds one row per student. A duplicate student ID fails the row. A valid row creates the student record and the enrollment, with no account (BR-064). The result shows each failed row and its reason.

Affects: ADM-D-011, ADM-D-025, BR-016, BR-026, BR-064. Status: Confirmed.

### ADM-US-009 Run a second import

As an admin, I want to run a second import, so that I can fix a wrong name or a wrong section.

Acceptance: the second import updates the name and the contact data. The account and the enrollment stay. A new section course assignment withdraws the old enrollment.

Affects: ADM-D-011, BR-017, ADM-OQ-004.

### ADM-US-010 Invite a staff account

As an admin, I want to invite an adviser or an auditor, so that the person gets one named account.

Acceptance: the form holds a name and an email. The system sends one link. The link expires in 48 hours. The person sets a password and accepts the role.

Affects: ADM-D-012, BR-018.

### ADM-US-011 Invite a replacement admin

As an admin, I want to invite a replacement admin, so that the school keeps two named admins.

Acceptance: the action is blocked when two active admins exist. The invitation uses the same link path. The audit row names the inviting admin and the new admin.

Affects: ADM-D-003, ADM-D-012, BR-003, BR-018.

### ADM-US-012 Recover a lost admin

As an admin, I want a setup command that resets a lost admin, so that the school is not locked out.

Acceptance: the command runs when no active admin can sign in. The command resets one named admin. The command refuses to run while an active admin can sign in.

Affects: ADM-D-003, BR-004, ADM-EC-006.

### ADM-US-013 Deactivate an account

As an admin, I want to deactivate an account with a reason, so that a person who leaves loses access and the records stay.

Acceptance: the form holds the account and a reason. The account cannot sign in after the action. The records stay readable. The audit row holds the actor, the target, and the reason.

Affects: ADM-D-019, BR-022, BR-029.

### ADM-US-014 Decide a company account

As an admin, I want to approve or reject a company account, so that a valid company can post and a weak record can change.

Acceptance: approve and reject need a reason on reject. A rejected company can submit again. The system blocks a duplicate name and address. Each decision writes an audit row.

Affects: ADM-D-014, ADM-D-018, BR-020, BR-024.

### ADM-US-015 Approve or revoke a membership

As an admin, I want to approve or revoke a company membership, so that one employer acts for one company.

Acceptance: the form holds the employer and the company. Approve sets one active membership. A switch to a second company needs a new approval. Revoke needs a reason.

Affects: ADM-D-015, BR-021.

### ADM-US-016 Suspend and reinstate a company

As an admin, I want to suspend and reinstate a company, so that a compliance issue stops new work without harm to live placements.

Acceptance: a suspension holds a reason. New postings, applications, and offers stop. Live placements continue. Reinstatement returns the account to approved.

Affects: ADM-D-017, BR-023, ADM-WF-002.

### ADM-US-017 Edit the permission matrix

As an admin, I want to edit the permission matrix, so that the school changes access without a code release.

Acceptance: the page lists fixed resource and action names. The admin sets each pair on or off for one role. Each save writes an audit row.

Affects: ADM-D-005, BR-006, BR-029.

### ADM-US-018 Reopen an evaluation

As an admin, I want to reopen a submitted evaluation with a reason, so that an evaluator can correct a mistake.

Acceptance: the form holds the evaluation and a reason. The evaluation becomes editable for the evaluator. The audit row holds the reason.

Affects: ADM-D-019, BR-022, BR-029.

### ADM-US-019 Override a completion

As an admin, I want to override a completion, so that the school closes a record with a documented exception.

Acceptance: the action needs both evaluations and the approved hours. The action needs a reason. A missing guard blocks the action.

Affects: ADM-D-016, ADM-D-019, BR-022.

### ADM-US-020 Reopen a verification case

As an admin, I want to reopen a rejected verification case with a reason, so that the employer can submit better evidence.

Acceptance: the case returns to the submitted state. The system keeps the actor and the time. The audit row holds the reason.

Affects: ADM-D-019, EMP-D-012, BR-022. Status: Confirmed.

### ADM-US-021 End a placement

As an admin, I want to end a placement with a reason, so that a broken placement stops and the records stay.

Acceptance: the form holds the placement, a reason, and an effective date. The placement state becomes ended. Hours and reports stay readable.

Affects: ADM-D-019, BR-022.

### ADM-US-022 Read the audit trail

As an admin, I want to read the audit trail of one record, so that I can explain who changed it and why.

Acceptance: the page lists the rows for one target. Each row holds the actor, the role, the action, the reason, the time, and the outcome. The page has no edit action.

Affects: ADM-D-023, BR-029.

### ADM-US-023 Read and export a report

As an admin, I want to read and export a report, so that the school can review one term.

Acceptance: show and export totals by program, term, and OJT status with the current filter. Do not show individual progress or student files.

Affects: ADM-D-022, BR-005, BR-028.

### ADM-US-024 Read an archived record

As an admin, I want to read an archived record, so that the school can answer a question after the retention period.

Acceptance: the page lists archived records by type and date. A record opens in a read-only panel. The page has no restore action.

Affects: BR-030. Source: archive/admin-pages.md. Status: Tentative.

### ADM-US-025 Decide a data subject request

As an admin, I want to decide a data subject request, so that the school meets its privacy duty.

Acceptance: the request holds a type and the details. The admin approves or rejects with a reason and the action taken. The audit row holds the decision.

Affects: BR-029. Source: archive/requirements.md. Status: Tentative.

### ADM-US-026 Receive the four admin notices

As an admin, I want the four notices by email, so that a record does not wait in the queue.

Acceptance: the system sends one notice for a company submission, a membership request, an expiry warning at 30 days, and a data request. Each notice names the record. The expiry warning names the end date.

Affects: ADM-D-021, BR-027.

### ADM-US-027 Create accounts for selected students

As an admin, I want to create accounts for selected students in one action, so that a class gets its invitations in one step.

Acceptance: the table holds a check box for each student. The admin selects one or more rows and starts one action. The system creates one account for each selected student. The system sends one invitation email with the link, the student ID, and the generated password (BR-066). The result reports each row as created, mailed, or skipped with a reason. Each creation writes an audit row.

Affects: ADM-D-025, STU-D-013, STU-D-014, BR-064, BR-065, BR-066. Status: Confirmed.

### ADM-US-028 Assign an auditor to a case

As an admin, I want to assign an auditor to a case, so that one person decides it.

Acceptance: the Admin assigns an unclaimed Review Request without deciding it. The first claim or assignment wins. A reassignment needs a reason. Catalyst logs each assignment.

Affects: AUD-D-002, AUD-D-005, BR-085, BR-089, BR-090. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- 28 stories cover the confirmed decisions.
- 26 stories are Confirmed. 2 stories are Tentative.
- Open: none.
