# Applications module

The applications module owns the application, the interview, and the offer.
An accepted offer is not clearance to start.

## Rules

- The student applies to a published posting of the own program in the active term.
- The eligibility check reads the year level, the enrollment, and the active placement.
- The student records consent before the resume and the endorsement letter reach the company.
- The resume and the endorsement letter must belong to the student, hold the expected document type, and be ready.
- One posting and one student hold one active application.
- The employer answers with the first useful response. An opened application is not a response.
- One open offer per application.
- An accepted offer withdraws the other open applications and reserves one posting slot.
- A closed, withdrawn, or expired offer returns the application to the shortlist.
- The status changes follow the transition table in `domain/application-policy.ts`.
- The employer reads the student name, the program, and the year level. The row holds no email and no student ID.
- Each change writes its audit row in the same transaction.

## Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `applyToPosting` | `application: create`, consent | Student |
| `withdrawApplication` | `application: withdraw`, own record | Student |
| `respondToOffer` | `offer: respond`, own record | Student |
| `reviewApplication` | `application: review`, own company | Employer |
| `scheduleInterview` | `interview: create`, own company | Employer |
| `sendOffer` | `offer: create`, own company | Employer |
| `withdrawOffer` | `offer: withdraw`, a reason | Employer |
| `listApplications`, `getApplication` | `application: read` | Student, employer, admin |

The employer reads the records of the own company through one active
membership. A revoked membership sees an empty queue.

## Offer acceptance

`respondOffer` runs in one transaction:

1. The offer is open and the deadline has not passed.
2. The posting holds a free slot.
3. The offer becomes accepted and the application becomes accepted.
4. The other open applications of the student become withdrawn, and their open
   offers become withdrawn.
5. The posting `filledSlots` rises by one.

The slot reservation and the acceptance commit together. The posting row
belongs to the internships module, and this adapter writes only the increment
that keeps `filledSlots` within `slots`.

## Placement origin

The accepted application is not the placement. The adviser clears the initial
folder, and the placement records the clearance. For a portal origin the
application stays linked on the clearance, not on the placement.

## Offer expiry

`expireOffers({ actor, now? })` runs one transaction:

1. It reads each open offer whose `responseDeadline` is before the cutoff.
2. Only an application in `offered` moves. It returns to `shortlisted` and its
   next step clears.
3. The offer becomes `expired`. The row and its history stay.
4. One `offer.expire` audit row lands for each offer.

An accepted, declined, or withdrawn offer never expires. The sweep reads no
placement row, so a live placement is not touched. The Admin holds the call for
this pass. The scheduled job belongs to the parent.

## Known gaps

- No expiry sweep marks an open offer as expired. The acceptance and the decline
  check the deadline, and a passed offer answers with a conflict.
- No notice is sent for a new application, an offer, or a decision.
- The adapter holds the posting slot increment inside the acceptance
  transaction. The internships module owns the posting table.
