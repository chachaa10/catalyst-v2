# Company Auditor Workflows and Status Flows

Role: Company Auditor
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
| [AUD-WF-001](#aud-wf-001-case-review) | Case review | Draft |

## 3. Workflows

### AUD-WF-001 Case review

Goal: Give each accreditation case one auditor decision.

Actor: Company Auditor. Other actors: Employer, Admin.

Trigger: The employer submits an accreditation case.

Steps:

1. The employer submits the case with the licence, the registration, and the MOA (BR-086).
2. The admin assigns the case to one auditor (BR-085).
3. The auditor reads the evidence and the program and term data.
4. The auditor approves or rejects with a reason (BR-087).
5. A rejection names the failed item.
6. On approval, the accreditation starts and ends at the term end (BR-088).

Failure paths:

| Failure | Effect | Recovery |
| --- | --- | --- |
| No auditor holds the case | The case waits | The admin assigns, or an auditor claims after two school days (BR-089) |
| The evidence file fails the scan | The auditor cannot read it | The employer uploads the file again (EMP-D-007) |
| The auditor rejects the case | No accreditation exists | The admin reopens the case (ADM-D-019), and the employer edits the evidence (EMP-D-012) |
| The term ends before the decision | The case closes unapproved | The employer opens a new case (BR-090) |

## 4. Status sets and transitions

### Verification case

| State | Meaning | Enter |
| --- | --- | --- |
| draft | The employer prepares the case | The employer opens it |
| submitted | The auditor can decide | The employer submits |
| approved | The accreditation starts | The auditor approves |
| rejected | The employer corrects the evidence | The auditor rejects with a reason |

### Accreditation

| State | Meaning | Enter |
| --- | --- | --- |
| active | The posting gate opens | The auditor approves the case |
| expired | The posting gate closes | The term end passes |

## 5. Failure paths per workflow

- AUD-WF-001: see the failure table in section 3.

## 6. Open questions

None.
