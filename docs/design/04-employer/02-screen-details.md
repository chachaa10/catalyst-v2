# Employer Screen Details

Role: Employer
Last updated: 2026-11-18
Status: Draft

## 1. How to read a screen

- Each row holds the information, the actions, and the four states.
- The employer reads the own company only.
- A pending account shows the waiting page. It shows no company data.

## 2. Screens

| ID | Information | Actions | Empty | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| EMP-SC-001 Home | Account state, postings, applications, hours to review | Open the next work | "Your account waits for approval." | Card skeleton | "The home did not load." Retry | The work shows |
| EMP-SC-002 Company profile | Eight fields, state | Create, edit | "No company yet. Create one." | Form skeleton | Field errors stay | The company saves. The state shows |
| EMP-SC-003 Membership | Company list, request state | Ask to join | "No company matches the name." | Table skeleton | "The companies did not load." Retry | The request enters pending |
| EMP-SC-004 Documents | Licence, registration, MOA, state | Upload, download | "No document yet. Upload the licence." | List skeleton | "The document did not upload." Retry | The file state shows |
| EMP-SC-005 Case | Company, program, term, evidence, state | Open, submit | "No case yet. Open a case." | Panel skeleton | "The case did not load." Retry | The case enters submitted |
| EMP-SC-006 Postings | Title, state, slots, filled, deadline | Create, open | "No posting yet. Create one." | Table skeleton | "The postings did not load." Retry | The rows show |
| EMP-SC-007 Posting form | Nine fields | Save draft | Blank form | Form skeleton | Field errors stay | The draft saves |
| EMP-SC-008 Posting detail | Posting, state, applications, gate result | Publish, close, reopen | "The posting is not found." | Panel skeleton | "The posting did not load." Retry | The state changes. The audit row shows |
| EMP-SC-009 Applications | Student name, program, posting, state, date | Filter, open | "No application yet." | Table skeleton | "The applications did not load." Retry | The rows show |
| EMP-SC-010 Application detail | Student fields, resume, cover letter, state, offer | Review, interview, offer, reject, withdraw | "The application is not found." | Panel skeleton | "The application did not load." Retry | The state changes. The student gets a notice |
| EMP-SC-011 Interview form | Date, time, mode, location, note | Save | Blank form | Form skeleton | Field errors stay | The interview saves. The state moves |
| EMP-SC-012 Offer form | Deadline | Send | Blank form | Form skeleton | Field errors stay | The offer sends. The student gets a notice |
| EMP-SC-013 Placements | Student, dates, minutes, state | Filter, open | "No placement yet." | Table skeleton | "The placements did not load." Retry | The rows show |
| EMP-SC-014 Placement detail | Student, dates, minutes, entries, report, evaluation, completion | Open the entry, the evaluation, the completion | "The placement is not found." | Panel skeleton | "The placement did not load." Retry | The record shows |
| EMP-SC-015 Time entry decision | Date, minutes, task, state | Approve, reject | "No entry waits." | Panel skeleton | "The entry did not load." Retry | The decision shows. The student gets a notice |
| EMP-SC-016 Evaluation form | Five scores, comment | Save draft, submit | Blank form | Form skeleton | Field errors stay | The evaluation locks |
| EMP-SC-017 Completion confirm | Minutes, evaluation, dates | Confirm | "The evaluation is missing." | Panel skeleton | "The completion did not load." Retry | The confirmation shows. The adviser can confirm |
| EMP-SC-018 Company engagement report | Company, accreditation, MOA end, postings, applications, offers, placements, completed | Filter, export | "No row for this filter." | Table skeleton | "The report did not load." Retry | The rows show. The export starts |

The employer reads the applicant name, program, and year level. The email and the student ID stay hidden (EMP-DD-002).
The resume and the cover letter open in the browser PDF viewer or download.
The completion confirm is disabled until the employer evaluation exists.
