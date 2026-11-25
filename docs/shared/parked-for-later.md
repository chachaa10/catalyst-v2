# Parked for Later

Role: shared (all roles)
Last updated: 2026-11-18
Status: Earlier design for reference

This list records questions from the earlier plan. Use the [current workflows](../README.md#2-first-release-guidance) and the [LCC pilot inputs](lcc-ojt-template-review.md#3-items-for-lcc-to-confirm-before-the-pilot) for release scope. The private daily journal is in scope.

## 1. How to use this file

- A topic waits here when it belongs to a later role.
- Each entry names the target role and the archive source.
- The topic returns to the role file when that role starts.
- An entry leaves this file only when a role file holds the confirmed detail.
- A topic that the school drops moves to section 3 with the reason.

## 2. Parked topics by target role

### OJT Adviser

| Topic | Why it waits | Source |
| --- | --- | --- |
| Adviser workspace pages and queue order | The plan needs the adviser role first | archive/requirements.md |
| Weekly report approval and rejection rules | The employer comment rule is open (XR-012) | archive/requirements.md |
| Adviser workload report content | The report columns are open (XR-004) | archive/admin-pages.md |
| Evaluation form and scoring detail | The evaluation belongs to the adviser work | archive/requirements.md |
| Completion confirmation by the adviser | The completion order is settled, the failure path is not | archive/requirements.md |

### Student

| Topic | Why it waits | Source |
| --- | --- | --- |
| Posting list and posting detail | Student discovery is a student story | archive/requirements.md |
| Apply flow and eligibility rules | Year-level mapping is open (XR-009) | archive/requirements.md |
| Offer answer and deadline warnings | The employer sends the offer | archive/requirements.md |
| Time entry form, overlap rule, and daily limit | Time work starts at the student | archive/requirements.md |
| Weekly report upload and revision view | The adviser owns the approval | archive/requirements.md |
| Evaluation view after both submissions | The scores come from two roles | archive/requirements.md |
| Data subject request | The student starts the request | archive/requirements.md |
| Student sign-in and first password warning | The sign-in name is settled (ADM-D-006). The first password warning waits | archive/decisions.md |

### Employer

| Topic | Why it waits | Source |
| --- | --- | --- |
| Company registration and document upload | Employer onboarding starts here | archive/requirements.md |
| Membership join request | The admin approves the membership | archive/role-matrix.md |
| MOA upload, renewal, and expiry | The owner is settled (ADM-D-002). The upload and renewal flow waits | archive/requirements.md |
| Posting create, publish, close, reopen | The employer owns the posting | archive/requirements.md |
| Application review, interview, offer, withdrawal | The employer owns the offer | archive/requirements.md |
| Time entry approval | The employer decides each entry | archive/requirements.md |
| Completion confirmation by the employer | The employer confirms first | archive/requirements.md |
| Supervisor identity and access | The supervisor rule is open (XR-015) | archive/database.dbml |

### Company Auditor

| Topic | Why it waits | Source |
| --- | --- | --- |
| Case assignment and case queue | The auditor works assigned cases only | archive/requirements.md |
| Evidence review and decision reason | The auditor decides the case | archive/requirements.md |
| MOA check at accreditation | The owner is settled (ADM-D-002). The case detail waits | archive/role-matrix.md |
| Accreditation expiry warning | The warning needs a recipient rule | archive/requirements.md |
| Auditor account creation | The admin creates the account | archive/admin-pages.md |

### Later release or out of scope

| Topic | Decision | Source |
| --- | --- | --- |
| MFA for the admin and the auditor | A later release | archive/decisions.md |
| In-app notifications | Out of scope for the first release | archive/requirements.md |
| Journal entry | Out of scope for the first release | archive/domain-glossary.md |
| Official grade computation | The school system keeps the grade | archive/requirements.md |
| Program and course editing | The lists live in code | archive/decisions.md |
| Multi-institution use | One institution in the first release | archive/requirements.md |
| Mobile app, chat, AI, payroll, LMS | Out of scope | archive/planning.md |
| Restore from the archive | The archive stays read-only | archive/admin-pages.md |

## 3. Dropped topics and the reason

Each dropped topic sits in the later-release table in section 2 with its reason.

The scope table in [overview-and-scope.md](overview-and-scope.md) repeats the item and the reason.

## 4. Closed topics that returned to a role file
