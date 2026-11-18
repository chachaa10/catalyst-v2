# Admin Workflows and Status Flows

Role: Admin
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
| [ADM-WF-001](#adm-wf-001-term-setup-and-close) | Term setup and close | Draft |
| [ADM-WF-002](#adm-wf-002-company-account-review) | Company account review | Draft |

## 3. Workflows

### ADM-WF-001 Term setup and close

Goal: Prepare one term and take it from planned to closed without a lost student record.

Actor: Admin. Other actors: Student, OJT Adviser, Employer.

Trigger: The school sets the calendar for a new term.

Steps:

1. The admin creates a term with a code, a name, a start date, and an end date. State: planned.
2. The admin creates a section for one program and the term.
3. The admin sets the section year level and the section code.
4. The admin adds each section course with one practicum course and one adviser.
5. The admin imports the students into the section courses.
6. The admin sets the term to active. The system blocks a second active term.
7. The active term accepts a posting, an application, and a new placement.
8. The admin sets the term to closed at the term end.
9. A placement that started in the term keeps hours, reports, evaluations, and completion.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| A row carries a duplicate student ID | The row fails | The admin fixes the row and runs the import again (ADM-D-011) |
| The term closes with a live placement | New records stop | The live placement keeps hours, reports, evaluations, and completion (ADM-D-009) |
| An adviser leaves mid-term | The placement holds an inactive adviser | The admin moves the placement with a reason (ADM-D-010) |
| Both admins lose access | No admin action is possible | The school runs the setup command (ADM-D-003) |
| A second term is set to active | The system blocks the change | The admin closes the current term first (ADM-D-013) |

### ADM-WF-002 Company account review

Goal: Bring a company account from submission to an approved account, and handle a rejection.

Actor: Admin. Other actor: Employer.

Trigger: The employer submits a company account.

Steps:

1. The employer submits the company data.
2. The system sets the account to pending.
3. The admin reads the company data.
4. The admin approves or rejects the account with a reason.
5. A rejected company corrects the data and submits again. The account returns to pending.
6. The admin suspends an approved company with a reason. New postings, applications, and offers stop. Live placements continue.
7. The admin reinstates the suspended company.

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| The admin rejects with no reason | The form blocks the save | The admin writes a reason |
| The company submits again with the same data | The account returns to pending | The admin rejects again with a clear reason |
| Two accounts name the same company | The system blocks the second account | The employer joins the existing company (ADM-D-018) |
| A suspension covers a live placement | The placement continues | The student finishes the hours (ADM-D-017) |

## 4. Status sets and transitions

### Term

| State | Meaning | Enter |
| --- | --- | --- |
| planned | The admin prepares the sections and the students | The admin creates the term |
| active | The term accepts a posting, an application, and a new placement | The admin sets the term to active, when no other term is active |
| closed | New records stop, and live placements finish | The admin sets the term to closed |

The decision states no return path from closed.

### Company account

| State | Meaning | Enter |
| --- | --- | --- |
| pending | The admin reviews the account | The employer submits, or a rejected company submits again |
| approved | The employer can act for the company | The admin approves, or reinstates a suspended account |
| rejected | The employer corrects the data | The admin rejects with a reason |
| suspended | New postings, applications, and offers stop, and live placements continue | The admin suspends with a reason |

The state set holds no deleted state.

## 5. Failure paths per workflow

- ADM-WF-001: see the failure table in section 3.
- ADM-WF-002: see the failure table in section 3.

## 6. Open questions

- ADM-OQ-008: does the system block a second company account with the same name and address?
- ADM-OQ-009: what are the suspension and reinstatement rules for a company account?
