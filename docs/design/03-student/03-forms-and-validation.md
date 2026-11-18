# Student Forms and Validation

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. How to read a form

- A field holds a name, a rule, and one error message.
- A needed field shows a star.
- The save keeps the entered data on a field error.

## 2. Form list

| ID | Form | Fields | Rules | Errors |
| --- | --- | --- | --- | --- |
| STU-FM-001 | Apply | Resume, cover letter, consent | PDF only. 10 MB each. The consent box is needed | "Choose a PDF file." "The file is larger than 10 MB." "Accept the consent to apply." |
| STU-FM-002 | Time entry | Date, start, end, break, task | Date inside the placement. End after start. Break 0 to 120 minutes. Task 3 to 200 characters. No overlap. At most 16 hours in the day | "The entry overlaps another entry." "The day passes 16 hours." "The end time is before the start time." |
| STU-FM-003 | Weekly report | Week, file | One PDF. 10 MB. The week is Monday to Sunday | "Choose a PDF file." "The file is larger than 10 MB." "The week is not open." |
| STU-FM-004 | Offer answer | Decision, reason | Accept or decline. The reason is optional | "The offer expired." |
| STU-FM-005 | Data request | Type, details | Type is access, correction, or deletion. Details 10 to 2,000 characters | "Choose a request type." "Enter the details." |
| STU-FM-006 | Program change | New program, reason | The program differs from the current one. Reason 10 to 500 characters. No live placement | "Choose a different program." "A live placement blocks the change." |

## 3. Cross-field rules

- An apply needs the four eligibility facts: active term, one section course, matching year level, and no live placement.
- One active application for each posting.
- One reapply after a withdrawal. A second withdrawal blocks a third try.
- A time entry date sits inside the placement dates.
- A weekly report week sits inside the placement dates.
- A program change waits for the live placement to end.

## 4. Duplicate rules

- One active application for each posting and student.
- One open offer for each application.
- One weekly report for each week and revision.
- One time entry can overlap no other entry.

## 5. Save and cancel

- Save checks the fields, then the eligibility, then the permission.
- A field error keeps the form and the data.
- A success returns to the record with a toast.
- An apply writes one audit row and one consent time.
- A time entry save writes one audit row.
- A report upload writes one audit row.
