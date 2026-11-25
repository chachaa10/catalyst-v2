# Employer Workflows and Status Flows

Role: Employer
Last updated: 2026-11-25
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
| [EMP-WF-003](#emp-wf-003-review-an-application-and-sign-the-form) | Review an application and sign the form | Confirmed |
| [EMP-WF-004](#emp-wf-004-host-a-student-and-confirm-completion) | Host a student and confirm completion | Confirmed |
| [EMP-WF-005](#emp-wf-005-change-the-company-representative) | Change the company representative | Confirmed |

## 3. Workflows

### EMP-WF-001 Company onboarding

Goal: Approve a company and its representative to recruit in Catalyst.

Actor: Employer. Other actors: Admin, Company Auditor.

Trigger: A company wants to host an OJT student.

Steps:

1. The employer registers one account with one email.
2. To create a company, the employer enters the company details and submits proof of registration. To join a company, the employer requests membership in the existing record.
3. The Company Auditor checks the new company’s proof of registration. This check does not need a MOA (EMP-D-015).
4. The Company Auditor also checks whether the person can act for the company. Registration verification does not grant access by itself.
5. The person can recruit after both checks pass. The Admin does not repeat either decision. See the [LCC workflow](../shared/lcc-ojt-workflow.md) for the release boundaries.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The company name and address match an existing company | The system blocks the duplicate company | The employer asks to join the existing company (BR-024). |
| Registration proof is missing or does not match the company | Registration stays unverified | The auditor names the item to correct. The employer corrects the evidence. |
| The auditor returns or rejects the proof | The employer cannot recruit through Catalyst | Read the reason. Correct the evidence if the auditor returns it. |

### EMP-WF-002 Posting lifecycle

Goal: Help a verified company find students through a posting.

Actor: Employer. Other actors: Student, Admin.

Trigger: The company holds verified registration and an approved representative, and it passes the recruitment checks in BR-070.

Steps:

1. The employer creates a draft posting with the fields in EMP-OQ-002.
2. The system checks the company approval and the representative’s access.
3. The employer publishes the posting.
4. The employer edits the posting before the first application (BR-071).
5. After the first application, the employer closes the posting with a reason or keeps it open.
6. The employer reopens a closed posting before the deadline.
7. The employer reviews and answers applications through EMP-WF-003.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The company or representative did not pass review | The employer cannot publish | The auditor decides the request. The employer can see what needs correction. |
| The employer edits after the first application | The edit is blocked | The employer closes the posting and opens a new one (BR-071) |
| The employer closes a posting with no reason | The form blocks the save | The employer writes a reason |
| The deadline passes | The posting takes no new application | The employer opens a new posting |

### EMP-WF-003 Review an application and sign the form

Goal: Give the student a useful response and a signed form if the company selects them.

1. An active Employer representative reads the company application queue and permitted applicant files. They do not see the student’s SCR.
2. The representative gives the first useful response within five school days. Opening the application does not count.
3. The representative can record or reschedule an interview, send an offer with a deadline, or reject the application.
4. The student answers the offer. The company signs the school’s company acceptance form and gives it to the student.
5. The student submits the form to the OJT Adviser. The student does not start until the adviser gives clearance.

Failure paths:

| Situation | Response |
| --- | --- |
| No useful response in five school days | Catalyst flags the delay for the student and reminds the employer. The application stays open. |
| The offer expires or the employer withdraws it before acceptance | The application returns to the shortlist. The employer can send a new offer under the usual checks. |
| The company signs the form but a clearance item fails | The student reads the adviser’s correction. There is no live placement yet. |
| The student found the company outside Catalyst | The company replies outside Catalyst. The student submits the signed form without an offer in Catalyst. |

### EMP-WF-004 Host a student and confirm completion

Goal: Record the company’s decisions for a cleared student.

1. The company names the person who supervises the student. That person does not need to use Catalyst.
2. The supervisor signs the student’s printed WARs.
3. After the adviser signs the PEF, the supervisor evaluates the student and signs the same form.
4. The student uploads the signed WARs and finished Narrative Report. The adviser records hours and decides completion.

### EMP-WF-005 Change the company representative

Goal: Remove an individual’s access without disrupting the company’s active placements.

1. The Admin revokes access for the person who leaves. The company keeps the work records and decision history.
2. Any remaining active representative can handle the company queue. The Company Auditor checks each new representative.
3. If no representative remains, Catalyst stops new public applications and offers. It keeps existing hiring records and deadlines.
4. If the company can still host, placements stay open. The adviser can record signed company proof until a representative can act again.
5. New hiring resumes after a representative has access and the company passes the usual checks.

See [EMP-D-016](decision-log.md#emp-d-016-one-company-queue). This workflow does not replace the company suspension or placement end rules.

## 4. Status sets and transitions

### Company account

| State | Meaning | Enter |
| --- | --- | --- |
| pending | The admin reviews the account | The employer submits |
| approved | The account passes review. Company access also needs an active membership. | The admin approves |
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
| accepted | The student chooses the company. Placement clearance still controls the start. | The student confirms the offer |
| declined | The student refuses | The student declines |
| expired | The deadline passed | The deadline passes |
| withdrawn | The employer stops it | The employer withdraws with a reason |

## 5. Failure paths per workflow

- EMP-WF-001: see the failure table in section 3.
- EMP-WF-002 and EMP-WF-003: see the failure tables in section 3.
- EMP-WF-004 and EMP-WF-005: see the steps for signed proof and representative loss.

## 6. Open questions

See [Employer open questions](open-questions.md).
