# Admin Forms and Validation

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. How to read a form

- A field holds a name, a rule, and one error message.
- A needed field shows a star.
- A field error shows under the field. A form error shows above the save bar.
- The save keeps the entered data on a field error.

## 2. Form list

| ID | Form | Fields | Rules | Errors |
| --- | --- | --- | --- | --- |
| ADM-FM-001 | Term | Code, name, start date, end date | Code 2 to 20 characters and unique. Name 2 to 80. End after start | "Enter a term code." "The end date must be after the start date." |
| ADM-FM-002 | Section | Code, program, term, year level | Code holds the program code, the year, and the letter. Unique in the term | "Enter a section code." "This section code already exists in the term." |
| ADM-FM-003 | Section course | Section, course, adviser | The section year matches the program OJT year. The course is the program OJT course. The adviser is active | "The section year must match the program OJT year." |
| ADM-FM-004 | Holiday | Term, date, name | The date sits inside the term. Unique in the term | "The date is already a holiday." "The date is outside the term." |
| ADM-FM-005 | Student | Student ID, first name, middle name, surname, extension name, year level, program, section course, email | Student ID 8 digits and unique among active. Email valid and unique. Middle and extension optional | "Enter 8 digits for the student ID." "This student ID already exists." "Enter a valid email." |
| ADM-FM-006 | Student import | One CSV file | CSV only. 5 MB. One header row. Nine columns | "Choose a CSV file." "The file holds no row." "The header does not match the template." |
| ADM-FM-007 | Staff invitation | Name, email, role | Email valid and unique. Role is adviser, auditor, or admin | "Enter a valid email." "Two active admins already exist." |
| ADM-FM-008 | Account deactivation | Account, reason | Reason 10 to 500 characters | "The reason is needed." |
| ADM-FM-009 | Company decision | Decision, reason | Reason needed for reject, suspend, and reinstate | "The reason is needed." |
| ADM-FM-010 | Membership decision | Decision, reason | Reason needed for reject and revoke. One active membership for each employer | "The reason is needed." "The employer holds an active membership." |
| ADM-FM-011 | Permission matrix | Role cells | At least one active admin keeps account and permission actions | "The save would lock out every admin." |
| ADM-FM-012 | Placement action | Action, placement, reason, effective date, new adviser | Reason 10 to 500. The placement is live. The new adviser is active | "The placement is not live." "The reason is needed." |
| ADM-FM-013 | Evaluation reopen | Evaluation, reason | The evaluation is submitted. Reason 10 to 500 | "The evaluation is not submitted." "The reason is needed." |
| ADM-FM-014 | Completion override | Placement, reason | Both evaluations exist. The approved hours reach the course hours. Reason 10 to 500 | "The completion needs both evaluations." "The approved hours are short." "The reason is needed." |
| ADM-FM-015 | Case assign or reopen | Case, auditor, reason | The case is submitted. Reason needed for a reassign and a reopen | "The case is not submitted." "The reason is needed." |
| ADM-FM-016 | Data request decision | Decision, reason, action taken | Reason 10 to 500. The action names the records | "The reason is needed." "Name the action taken." |
| ADM-FM-017 | Student account batch | Row selection | At least one row. The student holds an email. The account does not exist | "Select at least one student." "The student holds no email." "The account already exists." |
| ADM-FM-018 | Course hours | Program, code, name, default hours | The hours are a whole number from 1 to 1000. The program and the course are fixed | "Enter the hours." "The hours must be a whole number." |

## 3. Cross-field rules

- A term end date is after the start date.
- A holiday date sits inside the term.
- A section course holds the program OJT course, and the section year matches the program OJT year.
- The course hours are a whole number.
- A placement move names a new adviser who is active.
- A completion override needs both evaluations and the approved hours.
- A permission save leaves one active admin with the account and permission actions.

## 4. Duplicate rules

- A term code is unique.
- A section code is unique in the term.
- A holiday date is unique in the term.
- A student ID is unique among active records.
- A student email is unique.
- A staff email is unique.
- A company name and address pair is unique.
- A permission cell is unique for the role, the resource, and the action.

## 5. Save and cancel

- Save checks the fields, then the rules, then the permission.
- A field error keeps the form and the entered data.
- A form error shows above the save bar.
- Cancel returns to the list with the same filter.
- A success shows a toast and returns to the list, unless the form holds a next step.
- A save writes one audit row.
