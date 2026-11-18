# Employer Forms and Validation

Role: Employer
Last updated: 2026-11-18
Status: Draft

## 1. How to read a form

- A field holds a name, a rule, and one error message.
- A needed field shows a star.
- The save keeps the entered data on a field error.

## 2. Form list

| ID | Form | Fields | Rules | Errors |
| --- | --- | --- | --- | --- |
| EMP-FM-001 | Company | Name, address, contact name, contact email, contact phone, industry, website, description | Name and address unique. Phone, website, and description optional | "This company already exists. Ask to join it." "Enter a valid email." |
| EMP-FM-002 | Join request | Company, note | The company exists. The employer holds no active membership | "You hold an active membership." |
| EMP-FM-003 | Document upload | Kind, file, valid from, valid to | PDF, JPG, or PNG. 10 MB. The MOA holds the dates | "Choose a PDF, JPG, or PNG file." "The file is larger than 10 MB." |
| EMP-FM-004 | Case | Program, term, evidence | One company, one program, one term. The licence, the registration, and the MOA exist | "The evidence is incomplete." "A case already exists for this program and term." |
| EMP-FM-005 | Posting | Title, description, slots, conditions, location, work mode, start date, end date, deadline | Slots at least 1. End after start. Deadline before the end | "The end date must be after the start date." "The deadline must be before the end date." |
| EMP-FM-006 | Close posting | Reason | 10 to 500 characters | "The reason is needed." |
| EMP-FM-007 | Application decision | State, reason | Reason needed on reject | "The reason is needed." |
| EMP-FM-008 | Interview | Date, time, mode, location, note | Date and time in the future. Mode is onsite, remote, or phone | "Choose a future date." |
| EMP-FM-009 | Offer | Deadline | At least one school day. The default is 5 school days | "The deadline is in the past." |
| EMP-FM-010 | Withdraw offer | Reason | 10 to 500 characters | "The reason is needed." |
| EMP-FM-011 | Time entry decision | Decision, reason | Reason needed on reject | "The reason is needed." |
| EMP-FM-012 | Weekly report comment | Comment | Optional. At most 1,000 characters | "The comment is too long." |
| EMP-FM-013 | Evaluation | Five scores, comment | Each score 1 to 5. The comment is optional | "Enter a score for each criterion." |
| EMP-FM-014 | Completion confirm | Note | The evaluation exists. The note is optional | "The evaluation is missing." |

## 3. Cross-field rules

- A company edit waits for the accreditation decision.
- A posting edit waits for the first application.
- A publish needs a valid MOA and a valid accreditation.
- An offer deadline is a school day.
- A completion confirm needs the employer evaluation.
- A time entry reject needs a reason.

## 4. Duplicate rules

- One active membership for each employer.
- One company name and address pair.
- One case for each company, program, and term.
- One open offer for each application.
- One evaluation for each placement and the employer role.
- One completion for each placement.

## 5. Save and cancel

- Save checks the fields, then the state, then the permission.
- A field error keeps the form and the data.
- A success returns to the record with a toast.
- A save writes one audit row.
