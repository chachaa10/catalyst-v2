# Employer Journeys and Screen Inventory

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. Role context

- The employer reads the own company through one active membership.
- The desk is for the review. The phone is for a decision.
- The load is weekly. The peak is the offer deadline.
- The pressure is the applications, the offers, the time entries, and the completion.
- The tech comfort is moderate. Some owners use the portal rarely.
- The language is English.
- The employer does not read another company.
- A pending account shows the waiting page only.

## 2. User journeys

### J1 Register a company

1. Create the company.
2. Upload the licence, the registration, and the MOA.
3. Open the case.
4. Submit the case.
5. Wait for the admin.

The employer sees the waiting page and the case state.
The success shows "Case submitted" and the waiting page.

### J2 Join a company

1. Open the membership.
2. Choose the company.
3. Send the request.
4. Wait for the admin.

The employer sees the request state.
The success shows "Request sent" and the admin queue.

### J3 Post an internship

1. Open the postings.
2. Create the posting.
3. Save the draft, or publish.
4. The posting shows the state.

The employer sees the nine fields and the publish rule.
The success shows "Posting published" and the posting.

### J4 Review an application

1. Open the applications.
2. Open the application.
3. Read the student facts and the files.
4. Record the interview, send the offer, or reject.

The employer sees the state and the deadline.
The success shows the next state and the student notice.

### J5 Supervise the placement

1. Open the placements.
2. Open the placement.
3. Approve or reject the time entries.
4. Comment on the report.
5. Submit the evaluation.
6. Confirm the completion.

The employer sees the hours and the report.
The success shows the decision and the student notice.

### J6 Export the report

1. Open the company report.
2. Filter the period.
3. Export.

The employer sees the rows and the count.
The success starts the download.

## 3. Screen inventory

| ID | Screen | Group | Main action |
| --- | --- | --- | --- |
| EMP-SC-001 | Home | Home | Open the next work |
| EMP-SC-002 | Company profile | Company | Edit |
| EMP-SC-003 | Membership | Company | Send request |
| EMP-SC-004 | Documents | Company | Upload |
| EMP-SC-005 | Case | Company | Submit |
| EMP-SC-006 | Postings | Postings | Create |
| EMP-SC-007 | Posting form | Postings | Save draft, publish |
| EMP-SC-008 | Posting detail | Postings | Publish, close, reopen |
| EMP-SC-009 | Applications | Applications | Open |
| EMP-SC-010 | Application detail | Applications | Interview, offer, reject |
| EMP-SC-011 | Interview form | Applications | Save |
| EMP-SC-012 | Offer form | Applications | Send offer |
| EMP-SC-013 | Placements | Placements | Open |
| EMP-SC-014 | Placement detail | Placements | Open the time entry, the evaluation, the completion |
| EMP-SC-015 | Time entry decision | Placements | Approve or reject |
| EMP-SC-016 | Evaluation form | Placements | Submit |
| EMP-SC-017 | Completion confirm | Placements | Confirm |
| EMP-SC-018 | Company report | Reports | Export |

## 4. Entry points

- The sign-in opens the Home.
- A pending account shows the waiting page.
- The side nav holds Home, Company, Postings, Applications, Placements, and Reports.
- The phone bottom bar holds Home, Postings, Applications, Company, and More.
- The bell holds the notices.
- A deep link checks the active membership and the own company.

## 5. Parked items

- A second active company membership. One membership at a time (BR-021).
- A supervisor account. The supervisor stays a name (BR-079).
- A chat with the student. The portal holds the notices.
- A bulk application decision. Each application takes one decision.
