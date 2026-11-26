# Internships module

The internships module owns the postings that a verified company publishes for
one program and one term. It holds the posting rules and the slot capacity.

## Rules

- A posting belongs to one company, one program, and the school term.
- The employer creates a draft without a recruitment approval.
- A publication needs an active term, a free slot, a future deadline, and both
  recruitment checks from the verification module.
- The employer edits a posting only before the first application (BR-071).
  After that the employer closes the posting and opens a new one.
- The employer closes a posting with a reason.
- A closed posting reopens before its deadline while the term is active.
- A suspended company publishes nothing. The student list hides its postings.
- `filled_slots` never exceeds `slots`. The offer acceptance reserves the slot
  inside its own transaction.
- Each state change writes its audit row in the same transaction.

## Use cases

| Use case | Guard | Actor |
| --- | --- | --- |
| `createPosting` | `posting: create` on the own company | Employer |
| `updatePosting` | `posting: update`, no application yet | Employer |
| `publishPosting` | `posting: publish`, recruitment gate | Employer |
| `closePosting` | `posting: close`, a reason | Employer |
| `reopenPosting` | `posting: reopen`, before the deadline | Employer |
| `listPostings` | `posting: read` | Student, employer, admin |
| `getPosting` | `posting: read` | Student, employer, admin |

A student reads the published postings of the own program in the active term.
The program comes from the student profile, not from a form. An employer reads
the postings of the own company only.

## Layers

| Layer | File | Responsibility |
| --- | --- | --- |
| Domain | `domain/posting-policy.ts` | Posting facts, guards, and field checks |
| Domain | `domain/posting.ts` | Posting rows and the form input |
| Application | `application/postings.ts` | One use case per action |
| Application | `application/ports/internships-repository.ts` | Repository port and service tag |
| Persistence | `persistence/prisma-internships-repository.ts` | Prisma adapter and audit transaction |
| Contract | `internships.contract.ts` | Zod schemas for forms and filters |
| Public | `internships.public.ts` | Module facade for other modules and transport |
| Layer | `internships.layer.ts` | Wire the repository into the Effect layer |

## Slot capacity

The posting row holds `slots` and `filledSlots`. The applications module
reserves one slot when a student accepts an offer. It reads the posting facts,
checks the free slot, and writes the increment in the same transaction as the
offer acceptance. The internships module never writes an acceptance.

## Known gaps

- The search uses a title match. The posting search vector stays for the later
  full-text slice.
- No notice is sent when a posting opens or closes.
- The posting asks for the adviser-signed endorsement and the resume. The
  applications module holds that rule.
