# Organizations module

The organizations module owns company accounts, employer memberships, and MOAs.

## Rules

- The employer signup creates a pending company and a pending membership.
- The admin decides a pending company: approve or reject.
- The admin suspends an approved company with a reason.
- The admin reinstates a suspended company with a reason.
- A rejected company returns to pending when the employer submits again.
- A company name and address pair is unique.
- The admin decides a pending membership: approve or reject.
- The admin revokes an active membership with a reason.
- One employer holds one active membership.
- The admin reads a MOA and does not decide it.
- Each state change writes its audit row in the same transaction.

## Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `signupEmployer` | `company: create` | Employer |
| `resubmitCompany` | `company: update` | Employer, company scope |
| `decideCompany` | `company: decide`, `company: suspend`, `company: reinstate` | Admin |
| `decideMembership` | `membership: decide` | Admin |
| `decideMoa` | `moa: decide` | Auditor |

## Membership status

The status set holds pending, active, and revoked. A rejected membership stores
the revoked status with its reason.

## Membership requests

The employer asks to act for an existing company. The Admin decides.

| Use case | Guard | Role |
| --- | --- | --- |
| `requestMembership` | `membership: create` | Employer |
| `listOwnMemberships` | `membership: read` | Employer |
| `listCompanyPlacements` | `placement: read`, an active membership | Employer |

- The caller must hold an active employer account. A deactivated account and a
  non-employer role are refused.
- One open request for one user and company. A second request while one waits is
  a conflict with a message that names the Admin decision.
- An active membership answers with that row and writes nothing.
- A revoked membership reopens the same row as pending, so the unique key holds.
- The request queues the admin membership notice in the same transaction with the
  employer name and the company name only.
- No self-approval. `posting: create` still waits for the Admin decision.
- A suspended company takes no membership request.

## Company placements

`listCompanyPlacements({ actor, search })` returns the students hosted at the own
company with the narrow fields: student name, program code, year level, start,
end, status, and supervisor name. It holds no email, no student ID, no file, and
no hours.

A caller outside the company answers forbidden and writes a `placement.read`
denial row with the reason `out of scope`, so an empty list always means the
company hosts no student. The auditor and the Admin keep their own reads.
