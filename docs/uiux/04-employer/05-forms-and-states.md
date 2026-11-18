# Employer Forms and States

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the 14 forms, the validation, the data safety, and the states per screen.
The shared form rules live in A6. This file holds the employer fields and text.

## 2. Form list

| ID | Form | Fields, helpers, and placeholders | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| EMP-FM-001 | Company | Name, address, contact name, contact email, contact phone, industry, website, description | On blur and on submit | "This company already exists. Ask to join it." "Enter a valid email." | Keeps every value. |
| EMP-FM-002 | Join request | Company (choose) · Note | On submit | "You hold an active membership." | Keeps every value. |
| EMP-FM-003 | Document upload | Kind (licence, registration, or MOA) · File (PDF, JPG, or PNG, 10 MB) · Valid from · Valid to | On choose and on submit | "Choose a PDF, JPG, or PNG file." "The file is larger than 10 MB." | Keeps the file. |
| EMP-FM-004 | Case | Program (choose) · Term (choose) · Evidence (the licence, the registration, the MOA) | On submit | "The evidence is incomplete." "A case already exists for this program and term." | Keeps every value. |
| EMP-FM-005 | Posting | Title · Description · Slots · Conditions · Location · Work mode · Start date · End date · Deadline | On blur and on submit | "The end date must be after the start date." "The deadline must be before the end date." | Keeps every value. |
| EMP-FM-006 | Close posting | Reason (10-500) | On submit | "The reason is needed." | Keeps every value. |
| EMP-FM-007 | Application decision | State (review, interview, offer, or reject) · Reason (on reject) | On submit | "The reason is needed." | Keeps every value. |
| EMP-FM-008 | Interview | Date · Time · Mode (onsite, remote, or phone) · Location · Note | On blur and on submit | "Choose a future date." | Keeps every value. |
| EMP-FM-009 | Offer | Deadline (at least one school day, default 5) | On submit | "The deadline is in the past." | Keeps every value. |
| EMP-FM-010 | Withdraw offer | Reason (10-500) | On submit | "The reason is needed." | Keeps every value. |
| EMP-FM-011 | Time entry decision | Decision (approve or reject) · Reason (on reject) | On submit | "The reason is needed." | Keeps every value. |
| EMP-FM-012 | Weekly report comment | Comment (optional, 1000) | On submit | "The comment is too long." | Keeps every value. |
| EMP-FM-013 | Evaluation | Five scores (1-5) · Comment (optional) | On blur and on submit | "Enter a score for each criterion." | Keeps every value. |
| EMP-FM-014 | Completion confirm | Note (optional) | On submit | "The evaluation is missing." | Keeps every value. |

## 3. Validation timing

- A text field validates on blur and on submit.
- A file validates on choose and on submit.
- The first invalid field gets the focus.
- The error summary sits under the title after a failed submit.
- The submit is not disabled. The submit runs and shows the errors.

## 4. Data safety

- A field error keeps every value.
- A form error keeps every value.
- A network error keeps every value.
- The file stays in the form on an error.
- A session expiry keeps the draft for 10 minutes.
- A refresh shows the browser warning. The draft is kept.
- A cancel asks "Discard the changes? [Discard] [Keep editing]".

## 5. States per screen

| Screen | Empty | Loading | Partial | Error | Success | Offline | No permission |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home | "No work waits." | Card skeleton | Banner + retry | "The home did not load." [Retry] | The cards show | Banner + read | Full page |
| Company profile | "The company is not found." | Panel skeleton | Banner + retry | "The company did not load." [Retry] | The facts show | Banner + read | Full page |
| Membership | "No request yet." | Form skeleton | n/a | "The request did not send." | "Request sent." | The write is disabled | Full page |
| Documents | "No document yet." | Table skeleton | Banner + retry | "The documents did not load." [Retry] | The rows show | Banner + read | Full page |
| Case | "No case yet." | Form skeleton | n/a | "The case did not submit." | "Case submitted." | The write is disabled | Full page |
| Postings | "No posting yet." | Table skeleton | Banner + retry | "The postings did not load." [Retry] | The rows show | Banner + read | Full page |
| Posting form | Blank form | Form skeleton | n/a | "Field errors stay." | "Posting saved." | The write is disabled | Full page |
| Posting detail | "The posting is not found." | Panel skeleton | Banner + retry | "The posting did not load." [Retry] | The record shows | Banner + read | Full page |
| Applications | "No application yet." | Table skeleton | Banner + retry | "The applications did not load." [Retry] | The rows show | Banner + read | Full page |
| Application detail | "The application is not found." | Panel skeleton | Banner + retry | "The application did not load." [Retry] | The record shows | Banner + read | Full page |
| Interview form | Blank form | Form skeleton | n/a | "Field errors stay." | "Interview saved." | The write is disabled | Full page |
| Offer form | Blank form | Form skeleton | n/a | "Field errors stay." | "Offer sent." | The write is disabled | Full page |
| Placements | "No placement yet." | Table skeleton | Banner + retry | "The placements did not load." [Retry] | The rows show | Banner + read | Full page |
| Placement detail | "The placement is not found." | Panel skeleton | Banner + retry | "The placement did not load." [Retry] | The record shows | Banner + read | Full page |
| Time entry decision | Blank form | Form skeleton | n/a | "Field errors stay." | "Decision saved." | The write is disabled | Full page |
| Evaluation form | Blank form | Form skeleton | n/a | "Field errors stay." | "Evaluation submitted." | The write is disabled | Full page |
| Completion confirm | "The evaluation is missing." | Form skeleton | n/a | "Field errors stay." | "Completion confirmed." | The write is disabled | Full page |
| Company report | "No row for this filter." | Table skeleton | Banner + retry | "The report did not load." [Retry] | The rows show | Banner + read | Full page |

## 6. Disabled controls

See 03, section 5. The reason sits next to the control.

## 7. Open questions and risks

- Open: the phone decision. The decision bar stays at the bottom.
- Risk: the posting edit after the first application. The edit disables.
