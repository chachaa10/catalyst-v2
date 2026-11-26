# Verification module

The verification module owns the recruitment checks from the LCC OJT baseline.
A company and each person who acts for it need approval before the person can
recruit in Catalyst. The two checks are separate Review Requests with one
decision owner each. The Company Auditor decides both. The Admin assigns an
unclaimed request and never decides it.

The module also holds the earlier accreditation case slice. The first release
does not use accreditation. Read the recruitment review section first.

## Recruitment review

| Kind | Proof | Owner |
| --- | --- | --- |
| `company_registration` | The proof of registration for the company | Company Auditor |
| `representative_authority` | Proof that the person can act for the company | Company Auditor |

### Rules

- A registration document proves the organization. It does not prove that a person can act for it.
- The employer submits evidence and corrects a returned item. A correction stays in the same Review Request.
- A return keeps the request open. An approval or a rejection closes it.
- The first claim wins. An authorized auditor reads the evidence before a claim.
- Only the assigned auditor decides. The Admin assigns an unclaimed request and does not repeat the decision.
- An auditor who declares a conflict loses access and cannot claim the request again. The Admin reassigns it.
- Evidence files must belong to the company and hold the expected document type. The adapter checks both.
- The employer cannot post, publish, or answer an application until both checks pass and the membership is active.
- A suspended company cannot recruit. Suspension and reinstatement belong to the Admin.
- Each change writes its audit row in the same transaction.

### Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `submitCompanyRegistrationEvidence` | `case: create` on the own company | Employer |
| `submitRepresentativeEvidence` | `case: create` on the own company | Employer |
| `claimReviewRequest` | `case: assign`, no declared conflict | Company Auditor |
| `assignReviewRequest` | `case: assign` | Admin |
| `decideReviewRequest` | `case: decide`, assigned auditor only | Company Auditor |
| `declareReviewConflict` | `case: assign` | Company Auditor |
| `listReviewRequests` | `case: read` | Employer, auditor, admin |
| `checkRecruitmentGate` | None. Another module calls it after its own check | Internships, applications |

`readRecruitmentClearance` is the gate read. It returns three facts and no
personal data: the company review status, the suspension flag, and the
representative review status for the acting member.

The gate blocks with a `FORBIDDEN` error that names the next step. The posting
and application use cases call it before they write.

### Known gaps

- No email notice is sent for a new request or a decision.
- The evidence read writes no audit row yet. The file access slice adds it.

## Accreditation cases

The earlier accreditation slice stays in place.

## Rules

- The employer opens a case and submits it.
- The admin assigns one auditor to a submitted case.
- A reassign needs a reason. The audit row holds the old and the new auditor.
- The auditor decides a submitted case.
- The admin reopens a rejected case with a reason.
- A reopen returns the case to submitted and keeps the reason in the audit row.
- The case list holds the age in days and the auditor.
- A case with no decision closes unapproved when the term ends.
- Each state change writes its audit row in the same transaction.

## Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `assignCase` | `case: assign` | Admin |
| `reassignCase` | `case: assign` | Admin |
| `reopenCase` | `case: reopen` | Admin |
| `closeCasesForTerm` | None. The system acts at the term end | System |
| `getCase`, `listCases` | `case: read` | Admin, auditor |

An auditor reads the assigned cases only. The query filters on the auditor.

## Term end

`closeCasesForTerm({ termId })` sets each draft and submitted case of the term to
`closed_unapproved`. The academics term close calls it inside the same
transaction.

## Case status

The status set holds draft, submitted, approved, rejected, and closed_unapproved.
The last value has no return path.
