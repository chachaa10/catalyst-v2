# Student Screen List and Navigation

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- A screen holds one purpose and one main action.
- The student reads the own records and the published postings for the own program.
- The student uses a phone first.

## 2. Screen list

| ID | Screen | Purpose | Main data | Permission |
| --- | --- | --- | --- | --- |
| STU-SC-001 | Home | Show the next step | Step, hours, announcements | report: read |
| STU-SC-002 | Own record | Show the school record | Student ID, name, program, section, email | student: read |
| STU-SC-003 | Postings | List the open postings | Title, company, location, mode, dates, slots, deadline | posting: read |
| STU-SC-004 | Posting detail | Show one posting | Nine posting fields, company | posting: read |
| STU-SC-005 | Apply form | Apply with a resume and a cover letter | Files, consent | application: create |
| STU-SC-006 | Applications | List the own applications | Posting, company, state, date | application: read |
| STU-SC-007 | Application detail | Show one application and the offer | State, offer, deadline, withdraw | application: read, withdraw, offer: respond |
| STU-SC-008 | Placement detail | Show the placement, the hours, and the reports | Company, adviser, dates, minutes, weeks | placement: read |
| STU-SC-009 | Time entry form | Log one work block | Date, start, end, break, task | time_entry: create, update |
| STU-SC-010 | Weekly report upload | Upload one report for one week | File, week, late flag | weekly_report: create |
| STU-SC-011 | Announcements | Read the adviser announcements | Title, body, date | announcement: read |
| STU-SC-012 | Progress | Show the approved and remaining minutes | Approved, course total, remaining, evaluation | report: read |
| STU-SC-013 | Data request | Submit a privacy request | Type, details | data_request: create |
| STU-SC-014 | Program change | Ask for a program change | New program, reason | data_request: create |

## 3. Navigation map

```mermaid
flowchart TD
  HOME[Home] --> RECORD[Own record]
  HOME --> POSTINGS[Postings]
  POSTINGS --> POSTING[Posting detail]
  POSTING --> APPLY[Apply form]
  HOME --> APPS[Applications]
  APPS --> APP[Application detail]
  APP --> OFFER[Offer answer]
  HOME --> PLACEMENT[Placement detail]
  PLACEMENT --> ENTRY[Time entry form]
  PLACEMENT --> REPORT[Weekly report upload]
  PLACEMENT --> PROGRESS[Progress]
  HOME --> ANNOUNCE[Announcements]
  RECORD --> REQUEST[Data request]
  RECORD --> CHANGE[Program change]
```

## 4. Entry points and exits

- The home is the entry point after sign-in.
- The home shows one next step.
- The posting detail opens the apply form.
- The application detail opens the offer answer.
- The placement detail opens the time entry and the report upload.
- A deep link checks the student identity.
- A second student record stays hidden.

## 5. Parked items

- The own transcript export. The first release shows the progress page (STU-DD-001).
- An in-app inbox. The portal holds the announcement board only.
- A chat with the employer. The portal holds the notices.
