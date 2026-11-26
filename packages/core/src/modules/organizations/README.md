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
