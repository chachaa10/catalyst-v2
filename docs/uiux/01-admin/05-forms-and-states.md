# Admin Forms and States

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the 18 forms, the validation, the data safety, and the states per screen.
The shared form rules live in A6. This file holds the admin fields and text.
The action feedback lives in the register.

## 2. Form list

| ID | Form | Fields, helpers, and placeholders | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| ADM-FM-001 | Term | Code (2-20, unique) "2026-2027" · Name (2-80) "Academic year 2026-2027" · Start "12 Nov 2026" · End "20 Dec 2026" | On blur and on submit | "Enter a term code." "The end date must be after the start date." | Keeps every value. |
| ADM-FM-002 | Section | Code (program-year-letter) "BSIT-3A" · Program (choose) · Term (choose) · Year level (1-4) | On blur and on submit | "Enter a section code." "This section code already exists in the term." | Keeps every value. |
| ADM-FM-003 | Section course | Section (choose) · Course (fixed: the program OJT course) · Adviser (choose, active) | On blur and on submit | "The section year must match the program OJT year." | Keeps every value. |
| ADM-FM-004 | Holiday | Term (choose) · Date (inside the term) "12 Nov 2026" · Name "Foundation day" | On blur and on submit | "The date is already a holiday." "The date is outside the term." | Keeps every value. |
| ADM-FM-005 | Student | Student ID (8 digits) "20260001" · First name · Middle name (optional) · Surname · Extension name (optional) · Year level (1-4) · Program (choose) · Section course (choose) · Email `juan@example.com` | On blur and on submit | "Enter 8 digits for the student ID." "This student ID already exists." "Enter a valid email." | Keeps every value. |
| ADM-FM-006 | Student import | One CSV file (5 MB, 9 columns). [Download the template] | On choose and on submit | "Choose a CSV file." "The file holds no row." "The header does not match the template." | Keeps the file. |
| ADM-FM-007 | Staff invitation | Name · Email · Role (adviser, auditor, or admin) | On blur and on submit | "Enter a valid email." "Two active admins already exist." | Keeps every value. |
| ADM-FM-008 | Account deactivation | Account (the record) · Reason (10-500) | On submit | "The reason is needed." | Keeps every value. |
| ADM-FM-009 | Company decision | Decision (approve, reject, suspend, or reinstate) · Reason (10-500 for reject, suspend, and reinstate) | On submit | "The reason is needed." | Keeps every value. |
| ADM-FM-010 | Membership decision | Decision (approve, reject, or revoke) · Reason (10-500 for reject and revoke) | On submit | "The reason is needed." "The employer holds an active membership." | Keeps every value. |
| ADM-FM-011 | Permission matrix | Role cells (toggle). The save keeps one admin | On toggle and on submit | "The save would lock out every admin." | Keeps every cell. |
| ADM-FM-012 | Placement action | Action (end or move) · Placement (the record) · Reason (10-500) · Effective date (move) · New adviser (move, active) | On submit | "The placement is not live." "The reason is needed." | Keeps every value. |
| ADM-FM-013 | Evaluation reopen | Evaluation (the record) · Reason (10-500) | On submit | "The evaluation is not submitted." "The reason is needed." | Keeps every value. |
| ADM-FM-014 | Completion override | Placement (the record) · Reason (10-500) | On submit | "The completion needs both evaluations." "The approved hours are short." "The reason is needed." | Keeps every value. |
| ADM-FM-015 | Case assign or reopen | Case (the record) · Auditor (active) · Reason (10-500 for reassign and reopen) | On submit | "The case is not submitted." "The reason is needed." | Keeps every value. |
| ADM-FM-016 | Data request decision | Decision (approve or reject) · Reason (10-500) · Action taken (the records) | On submit | "The reason is needed." "Name the action taken." | Keeps every value. |
| ADM-FM-017 | Student account batch | Row selection (at least one row, the student holds an email, the account does not exist) | On submit | "Select at least one student." "The student holds no email." "The account already exists." | Keeps the selection. |
| ADM-FM-018 | Course hours | Program (fixed) · Code (fixed) · Name (fixed) · Default hours (1-1000) | On blur and on submit | "Enter the hours." "The hours must be a whole number." | Keeps every value. |

## 3. Validation timing

- A text field validates on blur and on submit.
- A select validates on change and on submit.
- The file validates on choose and on submit.
- The matrix validates on toggle and on submit.
- The first invalid field gets the focus.
- The error summary sits under the title after a failed submit.
- The save is not disabled. The save runs and shows the errors.

## 4. Data safety

- A field error keeps every value.
- A form error keeps every value.
- A network error keeps every value.
- A session expiry keeps the draft for 10 minutes.
- A refresh shows the browser warning. The draft is kept for 10 minutes.
- A cancel asks "Discard the changes? [Discard] [Keep editing]".
- The back asks the same.
- The save writes one audit row.

## 5. States per screen

| Screen | Empty | Loading | Partial | Error | Success | Offline | No permission |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home | "No work waits." | Card skeleton | Banner + retry | "The counts did not load." [Retry] | The counts show | Banner + read | Full page |
| Terms | "No term yet. Create a term." | Table skeleton | Banner + retry | "The terms did not load." [Retry] | The rows show | Banner + read | Full page |
| Term form | Blank form | Form skeleton | n/a | "Field errors stay. The save blocks." | "Saved. The list returns." | The write is disabled | Full page |
| Sections | "No section yet. Create a section." | Table skeleton | Banner + retry | "The sections did not load." [Retry] | The rows show | Banner + read | Full page |
| Section form | Blank form | Form skeleton | n/a | "Field errors stay. The save blocks." | "Saved. The list returns." | The write is disabled | Full page |
| Section courses | "No section course yet." | Table skeleton | Banner + retry | "The list did not load." [Retry] | The rows show | Banner + read | Full page |
| Section course form | Blank form | Form skeleton | n/a | "Field errors stay. The save blocks." | "Saved. The audit row shows." | The write is disabled | Full page |
| Holidays | "No holiday yet. Add a date." | Table skeleton | Banner + retry | "The holidays did not load." [Retry] | The date shows | Banner + read | Full page |
| Students | "No student yet. Import a class." | Table skeleton | Banner + retry | "The students did not load." [Retry] | The rows show | Banner + read | Full page |
| Student form | Blank form | Form skeleton | n/a | "Field errors stay. The save blocks." | "Saved. The list returns." | The write is disabled | Full page |
| Import | "Choose a CSV file." | Parse spinner | Row errors show | "The file was not loaded." | The result shows | Banner + retry | Full page |
| Staff accounts | "No staff account yet. Invite one." | Table skeleton | Banner + retry | "The accounts did not load." [Retry] | The rows show | Banner + read | Full page |
| Invitation | Blank form | Form skeleton | n/a | "Field errors stay. The save blocks." | "The invitation is queued." | The write is disabled | Full page |
| Matrix | The full matrix | Grid skeleton | n/a | "The matrix did not save." [Retry] | The cells save | The write is disabled | Full page |
| Companies | "No company yet." | Table skeleton | Banner + retry | "The companies did not load." [Retry] | The rows show | Banner + read | Full page |
| Company detail | "The company is not found." | Panel skeleton | Banner + retry | "The company did not load." [Retry] | The record shows | Banner + read | Full page |
| Memberships | "No request waits." | Table skeleton | Banner + retry | "The requests did not load." [Retry] | The decision shows | Banner + read | Full page |
| Cases | "No case waits." | Table skeleton | Banner + retry | "The cases did not load." [Retry] | The assignment shows | Banner + read | Full page |
| Placements | "No placement yet." | Table skeleton | Banner + retry | "The placements did not load." [Retry] | The action shows | Banner + read | Full page |
| Audit | "No row for this record." | Table skeleton | Banner + retry | "The audit did not load." [Retry] | The rows show | Banner + read | Full page |
| Reports hub | "No report data yet." | Card skeleton | Banner + retry | "The reports did not load." [Retry] | The report opens | Banner + read | Full page |
| Report detail | "No row for this filter. Clear the filter." | Table skeleton | Banner + retry | "The report did not load." [Retry] | The rows show | Banner + read | Full page |
| Archive | "The archive is empty." | Table skeleton | Banner + retry | "The archive did not load." [Retry] | The record opens | Banner + read | Full page |
| Data requests | "No request waits." | Table skeleton | Banner + retry | "The requests did not load." [Retry] | The decision shows | Banner + read | Full page |
| Courses | "No course yet." | Table skeleton | Banner + retry | "The courses did not load." [Retry] | The hours show | Banner + read | Full page |

## 6. Disabled controls

See 03, section 5. The reason sits next to the control.

## 7. Open questions and risks

- Risk: the admin phone write. The desk is the main device. The phone holds the read and the simple action.
- Risk: the import on a phone. The file picker works. The preview holds the cards.
- Risk: the matrix on a phone. One role at a time.
