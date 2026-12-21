# Catalyst — Glossary

Canonical domain terms for the Catalyst internship placement and academic
monitoring system. UI labels use these terms verbatim. This file defines
language only; it is not a specification.

## Roles

- **Admin** — The single system administrator. Governs accounts, academics,
  settings and reports. Cannot approve companies, change official hours, or
  approve internship completion. Cannot deactivate or archive their own
  account.
- **Company Manager** — Staff role that owns company verification, employer
  claims, posting moderation and company complaints.
- **Adviser** — Academic supervisor. Sees only students inside active
  adviser assignments (scopes). Approves deployment, hours and completion.
- **Employer** — Authorized representative of one company. Recruits for
  their own postings only.
- **Student** — Person seeking or undertaking an internship.

## Accounts and academics

- **Academic term** — A semester window (academic year + semester) with
  dates. Exactly one term is active at a time. Closing a term preserves all
  records and never terminates internships.
- **Institution** — A school using Catalyst. A deployment serves one
  institution in v1; the model admits more.
- **Program** — A degree program at an **Institution**, with an
  abbreviation, optional major, total year levels, OJT start year and
  required OJT hours.
- **Section** — A term-scoped grouping of students within one program and
  year level. Section names are generated (program + year level +
  identifier), e.g. `BSIS3A`.
- **Enrollment** — A student's placement in one term, program, year level
  and section. One current enrollment per student per term. Statuses:
  Enrolled, Inactive, Graduated, Withdrawn. History is preserved.
- **Adviser assignment** — A scope grant giving one adviser access to
  students of a program / year level / sections within a term. No
  assignment means no student access. Access is deduplicated across
  overlapping assignments.
- **Correction request** — A reviewed request to change protected identity
  or email fields. Current approved values stay in effect while pending.
  Approvals apply atomically with a recorded reason and preserved history.
- **Superseded** — A correction request that is no longer applicable
  because a newer request replaced it, an applied change overtook it, or
  the record changed underneath it. It was filed validly and never judged
  on its merits: distinct from Cancelled (requester withdrew it) and from
  Rejected (a reviewer refused it). Only a correction request is
  Superseded; an ordinary field edit or a replaced Terms version is not.
- **Privacy request** — A data-subject request (access, correction,
  objection, erasure/blocking, portability, consent withdrawal) handled
  with identity verification and a recorded decision. Routine
  acknowledgement of a notice is not a Privacy request.

## Terms

- **Terms acknowledgement** — The recorded act by which a person with an
  account agrees to the effective version of the Institution's Terms and
  Conditions and acknowledges the Privacy Notice before continued use.
  Not a Privacy request and not a Deployment.
- **Approved copy** — Institution-approved text of a version of the Terms
  or the Privacy Notice. Draft or placeholder text does not replace text
  already in force.

## Placements

- **Internship posting** — A verified company's reviewed internship
  offering with capacity, eligibility and a deadline.
- **Saved search** — A student's named posting search criteria, saved
  for re-running against current postings. Results are never stored.
- **Application** — A student's candidacy for one posting, with its own
  history. Its status mirrors the outcome of its current offer: when an
  offer is accepted the application is **Offer Accepted** (and a placement
  is created); when an offer is declined it is **Offer Declined**; when an
  offer expires unanswered it is **Expired**. Declined and Expired are
  resting states, not terminal: an employer may issue a new offer on the
  same application, returning it to Offered. Terminal states are Offer
  Accepted, Rejected, Withdrawn and Closed. Full lifecycle: Submitted,
  Under Review, Shortlisted, Offered, Offer Accepted, Offer Declined,
  Rejected, Withdrawn, Closed, Expired.
- **Offer** — An employer's time-bound proposal on one application. An
  application can receive successive offers over time; each offer records
  its own outcome (Pending, Accepted, Declined, Expired, Withdrawn).
- **Placement** — A confirmed internship. Exactly one ongoing placement
  per student across both pathways; an Inactive (paused) placement still
  counts as that one ongoing placement. Statuses include Pending
  Requirements, Pending Deployment, Active, Inactive, Pending Completion
  Review, Completed, Cancelled, Terminated.
- **External placement** — A first-class placement where the student
  secured the internship independently. No Employer account or posting is
  created; the company is verified by the Company Manager and suitability
  by the Adviser.
- **Internal placement** — A placement confirmed through a Catalyst
  posting and accepted offer.
- **Work arrangement** — How an internship is performed. Catalyst accepts
  onsite internships only; hybrid and remote arrangements are not accepted.
- **Deployment** — Adviser approval that a confirmed placement may start;
  records the official start date.
- **Rendered hours** — Official hours counted only from approved time
  records plus authorized carry-over, against the required-hours snapshot
  taken at placement confirmation.
- **Completion** — Adviser approval after required hours and completion
  documents; records the official completion date.
- **Narrative report** — The final document compilation submitted for
  completion of a placement. This is its official name.
- **Daily journal** — A student's private notebook during a placement.
  Entries are note-taking only: they are never submitted, reviewed, or
  approved, and may record whatever the student wants. Saved entries are
  source material for a weekly report.
- **Ledger** — A during-internship document submission for a placement,
  distinct from the Daily Time Record captured in time records.
- **Needs revision** — A reviewer outcome for a document submission, time
  record, or weekly report that is wanted but returned for correction. The
  same submission or record continues; a corrected resubmission is
  expected. Distinct from Rejection. It does not describe a change refused
  by a Catalyst rule that preserves existing access.
- **Rejection** — A reviewer outcome for a document submission, time
  record, or weekly report where that attempt fails on its merits: wrong
  document, invalid or unacceptable content. A recorded reason or feedback
  is required and history is preserved; any resubmission is a new attempt
  under the same logical submission or record. Distinct from Needs
  revision and from a refusal produced by a Catalyst rule.

## Governance

- **Audit log** — Append-only durable record of significant actions:
  actor, role, action, entity, previous and new values, reason when
  required, timestamp and request ID. Sensitive values are masked. A
  Consequence is not an Audit log entry.
- **Consequence** — The user-facing account of a completed action: the
  entity, what was done, and the previous and new values of only the
  fields that changed. It belongs to that response and is not a kept
  record.
- **Archive** — Soft deletion that preserves the record and its history.
  Distinct from deactivation (account access) and from rejection,
  cancellation, termination or completion.
- **Inactive** — Paused but still alive: excluded from ordinary operational
  use, resumable, history retained. Used only where pause is distinct from
  ending: a **Program** not taking new intake while current students
  continue (not Archive); an **Enrollment** on leave of absence (not
  Withdrawn); a dormant **Company** (not Suspended by the Company
  Manager); a paused **Internship posting** (not Closed); a **Placement**
  paused mid-internship (not cancelled or terminated).
- **Permission matrix** — The Admin-maintained statement of what each role
  may do. Every other role receives the effective permissions. Enforcement
  is server-side, deny-by-default.
- **Admin lockout** — A state in which no Admin can administer Catalyst. A
  change that would produce it is refused while existing access stays in
  effect.
- **Protected information** — Identity and academic fields classified as
  self-editable, approval-required, Admin-controlled or system-controlled.
  Ownership alone does not grant permission to modify every field.
- **Slug** — An opaque, immutable public identifier for an addressable
  resource. Slugs identify; they never grant access.
- **Wayfinding group** — One of six admin navigation groups (Home, Setup,
  People, Companies, Records, Output). Each group has a hue that marks the
  place; actions always stay primary blue.
