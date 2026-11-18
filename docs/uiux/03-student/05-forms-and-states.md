# Student Forms and States

Role: Student
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the six forms, the validation, the data safety, and the states per screen.
The shared form rules live in A6. This file holds the student fields and text.

## 2. Form list

| ID | Form | Fields, helpers, and placeholders | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| STU-FM-001 | Apply | Resume (PDF, 10 MB) · Cover letter (PDF, 10 MB) · Consent (checkbox) | On choose and on submit | "Choose a PDF file." "The file is larger than 10 MB." "Accept the consent to apply." | Keeps the files and the consent. |
| STU-FM-002 | Time entry | Date (inside the placement) · Start · End · Break (0-120) · Task (3-200) | On blur and on submit | "The entry overlaps another entry." "The day passes 16 hours." "The end time is before the start time." | Keeps every value. |
| STU-FM-003 | Weekly report | Week (Monday to Sunday, inside the placement) · File (PDF, 10 MB) | On choose and on submit | "Choose a PDF file." "The file is larger than 10 MB." "The week is not open." | Keeps the file. |
| STU-FM-004 | Offer answer | Decision (accept or decline) · Reason (optional) | On submit | "The offer expired." | Keeps every value. |
| STU-FM-005 | Data request | Type (access, correction, or deletion) · Details (10-2000) | On blur and on submit | "Choose a request type." "Enter the details." | Keeps every value. |
| STU-FM-006 | Program change | New program (differs) · Reason (10-500) | On blur and on submit | "Choose a different program." "A live placement blocks the change." | Keeps every value. |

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
- The files stay in the form on an error.
- A session expiry keeps the draft for 10 minutes.
- A refresh shows the browser warning. The draft is kept.
- A cancel asks "Discard the changes? [Discard] [Keep editing]".

## 5. States per screen

| Screen | Empty | Loading | Partial | Error | Success | Offline | No permission |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home | "No next step." | Card skeleton | Banner + retry | "The home did not load." [Retry] | The step shows | Banner + read | Full page |
| Own record | "The record is not found." | Panel skeleton | Banner + retry | "The record did not load." [Retry] | The facts show | Banner + read | Full page |
| Postings | "No posting yet." | Card skeleton | Banner + retry | "The postings did not load." [Retry] | The cards show | Banner + read | Full page |
| Posting detail | "The posting is closed." | Panel skeleton | Banner + retry | "The posting did not load." [Retry] | The facts show | Banner + read | Full page |
| Apply form | Blank form | Form skeleton | n/a | "Field errors stay." | "Application sent." | The write is disabled | Full page |
| Applications | "No application yet." | Card skeleton | Banner + retry | "The applications did not load." [Retry] | The cards show | Banner + read | Full page |
| Application detail | "The application is not found." | Panel skeleton | Banner + retry | "The application did not load." [Retry] | The offer shows | Banner + read | Full page |
| Placement | "No placement yet." | Panel skeleton | Banner + retry | "The placement did not load." [Retry] | The record shows | Banner + read | Full page |
| Time entry | Blank form | Form skeleton | n/a | "Field errors stay." | "Time entry saved." | The write is disabled | Full page |
| Report upload | "No week open." | Form skeleton | n/a | "Field errors stay." | "Report uploaded." | The write is disabled | Full page |
| Announcements | "No announcement yet." | Card skeleton | Banner + retry | "The announcements did not load." [Retry] | The cards show | Banner + read | Full page |
| Progress | "No hours yet." | Panel skeleton | Banner + retry | "The progress did not load." [Retry] | The hours show | Banner + read | Full page |
| Data request | Blank form | Form skeleton | n/a | "Field errors stay." | "Request sent." | The write is disabled | Full page |
| Program change | Blank form | Form skeleton | n/a | "Field errors stay." | "Request sent." | The write is disabled | Full page |

## 6. Disabled controls

See 03, section 5. The reason sits next to the control.

## 7. Open questions and risks

- Open: the applications sit under "More". The Home next step links to the offer.
- Risk: the 10 MB upload on a slow link. The progress bar and the retry hold it.
