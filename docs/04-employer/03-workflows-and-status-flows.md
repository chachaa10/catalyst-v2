# Employer Workflows and Status Flows

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a workflow

- A workflow holds a goal, an actor, a trigger, and numbered steps.
- Each step names the actor that acts.
- A status flow names each state and the event that moves the record.
- A failure path names what can go wrong and who repairs it.

## 2. Workflow index

| ID | Workflow | Status |
| --- | --- | --- |
| [EMP-WF-001](#emp-wf-001-company-onboarding) | Company onboarding | Draft |
| [EMP-WF-002](#emp-wf-002-posting-lifecycle) | Posting lifecycle | Draft |

## 3. Workflows

### EMP-WF-001 Company onboarding

Goal: Move one employer from a new account to an accredited company.

Actor: Employer. Other actors: Admin, Company Auditor.

Trigger: A company wants to host an OJT student.

Steps:

1. The employer registers one account with one email.
2. The employer creates a company or asks to join an existing company (BR-068).
3. The employer uploads the licence, the registration, and the signed MOA (BR-069).
4. The admin approves the account and the membership.
5. The employer opens an accreditation case for the company, the program, and the term.
6. The auditor decides the case (ADM-D-002).
7. The company holds an accreditation for the term.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The company name and address match an existing company | The system blocks the new account | The employer joins the existing company (BR-024) |
| The auditor rejects the case | No accreditation exists | The admin reopens the case (ADM-D-019) |
| The admin rejects the account | The employer cannot post | The employer corrects the data and submits again (BR-020) |

### EMP-WF-002 Posting lifecycle

Goal: Turn an accredited company into a filled placement.

Actor: Employer. Other actors: Student, Admin.

Trigger: The company holds a valid MOA and a valid accreditation.

Steps:

1. The employer creates a draft posting with the fields in EMP-OQ-002.
2. The system checks the MOA and the accreditation (BR-070).
3. The employer publishes the posting.
4. The employer edits the posting before the first application (BR-071).
5. After the first application, the employer closes the posting with a reason or keeps it open.
6. The employer reopens a closed posting before the deadline.
7. The employer reviews the applications and sends an offer.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The MOA or the accreditation is missing | The publish action is blocked | The employer completes the evidence (BR-070) |
| The employer edits after the first application | The edit is blocked | The employer closes the posting and opens a new one (BR-071) |
| The employer closes a posting with no reason | The form blocks the save | The employer writes a reason |
| The deadline passes | The posting takes no new application | The employer opens a new posting |

## 4. Status sets and transitions

### Company account

| State | Meaning | Enter |
| --- | --- | --- |
| pending | The admin reviews the account | The employer submits |
| approved | The employer acts for the company | The admin approves |
| rejected | The employer corrects the data | The admin rejects with a reason |
| suspended | New work stops | The admin suspends with a reason |

### Company membership

| State | Meaning | Enter |
| --- | --- | --- |
| pending | The admin reviews the request | The employer asks to join |
| active | The employer acts for the company | The admin approves |
| revoked | The employer loses access | The admin revokes with a reason |

### Posting

| State | Meaning | Enter |
| --- | --- | --- |
| draft | The employer prepares the posting | The employer creates it |
| published | Students can apply | The employer publishes |
| closed | No new application | The employer closes with a reason |

### Offer

| State | Meaning | Enter |
| --- | --- | --- |
| open | The student has time to answer | The employer sends the offer |
| accepted | The placement starts | The student accepts |
| declined | The student refuses | The student declines |
| expired | The deadline passed | The deadline passes |
| withdrawn | The employer stops it | The employer withdraws with a reason |

## 5. Failure paths per workflow

- EMP-WF-001: see the failure table in section 3.
- EMP-WF-002: see the failure table in section 3.

## 6. Open questions

- EMP-OQ-001: which company fields are needed?
- EMP-OQ-002: which posting fields and slot rules apply?
- EMP-OQ-005: does the supervisor hold an account?
- EMP-OQ-007: how does a rejected case return to the employer?
