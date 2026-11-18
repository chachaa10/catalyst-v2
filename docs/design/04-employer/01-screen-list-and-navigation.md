# Employer Screen List and Navigation

Role: Employer
Last updated: 2026-11-18
Status: Draft

## 1. How to read this file

- A screen holds one purpose and one main action.
- The employer reads the own company through one active membership.
- The employer uses a desktop for review and a phone for a decision.

## 2. Screen list

| ID | Screen | Purpose | Main data | Permission |
| --- | --- | --- | --- | --- |
| EMP-SC-001 | Home | Show the account state and the next work | Account state, postings, applications, hours | company: read |
| EMP-SC-002 | Company profile | Create or edit the company | Eight fields | company: read, create, update |
| EMP-SC-003 | Membership | Ask to join a company | Company list, request state | membership: read, create |
| EMP-SC-004 | Documents | Upload and read the evidence | Licence, registration, MOA | company_document: upload, read |
| EMP-SC-005 | Case | Open and submit an accreditation case | Company, program, term, evidence | case: read, create |
| EMP-SC-006 | Postings | List the own postings | Title, state, slots, filled, deadline | posting: read |
| EMP-SC-007 | Posting form | Create or edit a posting | Nine fields | posting: create, update |
| EMP-SC-008 | Posting detail | Publish, close, reopen, and read the applications | Posting, state, applications | posting: publish, close, reopen |
| EMP-SC-009 | Applications | List the applications for the own postings | Student, posting, state, date | application: read |
| EMP-SC-010 | Application detail | Review, interview, offer, or reject | Student fields, files, state, offer | application: review, offer: create, withdraw |
| EMP-SC-011 | Interview form | Record one interview | Date, time, mode, location, note | interview: create |
| EMP-SC-012 | Offer form | Send an offer | Deadline | offer: create |
| EMP-SC-013 | Placements | List the own placements | Student, dates, minutes, state | placement: read |
| EMP-SC-014 | Placement detail | Read the hours, the report, the evaluation, and the completion | Time entries, report, evaluation, completion | placement: read |
| EMP-SC-015 | Time entry decision | Approve or reject one entry | Date, minutes, task | time_entry: decide |
| EMP-SC-016 | Evaluation form | Submit the five scores | Five scores, comment | evaluation: create |
| EMP-SC-017 | Completion confirm | Confirm first | Minutes, evaluation, dates | completion: confirm |
| EMP-SC-018 | Company engagement report | Read the own company report | Postings, applications, offers, placements, completed students | report: read, export |

## 3. Navigation map

```mermaid
flowchart TD
  HOME[Home] --> COMPANY[Company profile]
  HOME --> DOCS[Documents]
  HOME --> CASE[Case]
  HOME --> POSTINGS[Postings]
  POSTINGS --> POSTFORM[Posting form]
  POSTINGS --> POSTDETAIL[Posting detail]
  POSTDETAIL --> APPS[Applications]
  APPS --> APP[Application detail]
  APP --> INTERVIEW[Interview form]
  APP --> OFFER[Offer form]
  HOME --> PLACEMENTS[Placements]
  PLACEMENTS --> PLACEMENT[Placement detail]
  PLACEMENT --> ENTRY[Time entry decision]
  PLACEMENT --> EVAL[Evaluation form]
  PLACEMENT --> COMPLETE[Completion confirm]
  HOME --> REPORT[Company engagement report]
  HOME --> MEMBER[Membership]
```

## 4. Entry points and exits

- The home is the entry point after sign-in.
- A pending account shows the waiting page only.
- The posting detail opens the applications.
- The application detail opens the interview and the offer.
- The placement detail opens the time entry, the evaluation, and the completion.
- A deep link checks the active membership and the own company.

## 5. Parked items

- A second active company membership. One membership at a time (BR-021).
- A supervisor account. The supervisor stays a name (BR-079).
- A chat with the student. The portal holds the notices.
- A bulk application decision. Each application takes one decision.
