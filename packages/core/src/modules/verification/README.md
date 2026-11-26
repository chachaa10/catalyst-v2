# Verification module

The verification module owns accreditation cases for one company, program, and term.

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
