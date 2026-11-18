# Student Screen Details

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. How to read a screen

- Each row holds the information, the actions, and the four states.
- The student reads the own record only.
- The page uses a card layout on a phone.

## 2. Screens

| ID | Information | Actions | Empty | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| STU-SC-001 Home | Next step, approved minutes, course minutes, announcements | Open the step | "No step waits." | Card skeleton | "The home did not load." Retry | The step shows |
| STU-SC-002 Own record | Student ID, name, year, program, section, email | Open a request | "The record is not found." | Panel skeleton | "The record did not load." Retry | The record shows |
| STU-SC-003 Postings | Title, company, location, mode, dates, slots, deadline | Filter, open | "No posting is open for your program." | Card skeleton | "The postings did not load." Retry | The postings show |
| STU-SC-004 Posting detail | Nine fields, company data, slots | Apply, back | "The posting closed." | Panel skeleton | "The posting did not load." Retry | The apply button shows |
| STU-SC-005 Apply form | Resume, cover letter, consent | Upload, send | Blank form | Form skeleton | Field errors stay | "Application sent." |
| STU-SC-006 Applications | Posting, company, state, date | Filter, open | "No application yet. Browse the postings." | Table skeleton | "The applications did not load." Retry | The rows show |
| STU-SC-007 Application detail | State, offer, deadline, history | Withdraw, accept, decline | "The application is not found." | Panel skeleton | "The application did not load." Retry | The state shows. The next step shows |
| STU-SC-008 Placement detail | Company, adviser, dates, minutes, weeks | Log an entry, upload a report | "No placement yet." | Panel skeleton | "The placement did not load." Retry | The hours and the weeks show |
| STU-SC-009 Time entry form | Date, start, end, break, task, minutes | Save, submit | Blank form | Form skeleton | Field errors stay | "Entry sent to the employer." |
| STU-SC-010 Weekly report upload | Week, file, late flag | Upload, replace | "No week is open." | Form skeleton | "Choose a PDF file." | "Report sent to the adviser." |
| STU-SC-011 Announcements | Title, body, date, adviser | Read | "No announcement yet." | Card skeleton | "The announcements did not load." Retry | The messages show |
| STU-SC-012 Progress | Approved minutes, course minutes, remaining, evaluation summary | Read | "No placement yet." | Card skeleton | "The progress did not load." Retry | The minutes show |
| STU-SC-013 Data request | Type, details | Send | Blank form | Form skeleton | Field errors stay | "Request sent to the admin." |
| STU-SC-014 Program change | New program, reason | Send | Blank form | Form skeleton | Field errors stay | "Request sent to the admin." |

The offer answer is a dialog on the application detail.
The withdraw action is a dialog with a reason.
The evaluation summary shows "Pending" until both evaluations submit (BR-103).
The late report shows a "Late" badge. The upload still works.
