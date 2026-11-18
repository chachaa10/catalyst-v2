# Admin Decision Log, Part B

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## Decisions D-009 to D-016

### ADM-D-009 Term states

ID: ADM-D-009

Topic: Term states

Question asked: What does each term state block, and how does a student finish after the term closes?

Decision: Only an active term accepts a new posting, a new application, and a new placement. A closed term blocks new records. A placement that started in the term keeps hours, reports, evaluations, and completion open.

Reason: It matches the school calendar and keeps a late completion possible. A full block traps a student with short hours. Two states lose the setup stage.

Alternatives considered: B, a closed term blocks every write. C, two states only.

Affects: XR-014, BR-013, BR-014, ADM-WF-001, ADM-EC-003

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

Revises: archive/requirements.md section 7.1. The archive blocks a new time entry in a closed term. This decision keeps hours open for a placement that started in the term.

### ADM-D-010 Adviser change on a live placement

ID: ADM-D-010

Topic: Adviser change on a live placement

Question asked: What happens to a live placement when the school changes the adviser of a section course?

Decision: A section course adviser change applies to new placements only. The admin can move one placement to a new adviser with a reason and an audit row.

Reason: It keeps a stable adviser scope and gives one controlled recovery path. A bulk move rewrites history. No exception leaves a student with an adviser who left.

Alternatives considered: B, the change applies to every placement. C, no exception.

Affects: BR-015, ADM-EC-002

Source: archive/decisions.md

Date: 2026-11-18

Status: Confirmed

Revises: ADR-016 in the archive says the admin does not move an existing placement. This decision adds one controlled exception.

### ADM-D-011 Student import and repeats

ID: ADM-D-011

Topic: Student import and repeats

Question asked: What happens on a duplicate student ID and on a second import?

Decision: The import accepts one row per student ID, and a duplicate row fails. A second import updates the name and the contact data and keeps the enrollment. A new section course assignment withdraws the old enrollment.

Reason: It fixes a wrong name without a new account and keeps the history. A full replace loses the record. A skip leaves the wrong data in place.

Alternatives considered: B, a re-import replaces the student record. C, the import skips an existing ID.

Affects: BR-016, BR-017, ADM-EC-004, ADM-OQ-004

Source: archive/requirements.md

Date: 2026-11-18

Status: Revised. Replaced by [ADM-D-025](decision-log-d-records-and-schedules.md#adm-d-025-staged-student-accounts).

### ADM-D-012 Staff account path

ID: ADM-D-012

Topic: Staff account path

Question asked: How does a new admin, adviser, or auditor account start?

Decision: The admin invites the account by email with a one-time link. The link expires in 48 hours. The person sets a password and accepts the role.

Reason: One path serves the admin, the adviser, and the auditor. No password sits in a screen or a mailbox. A password by email is unsafe. A password shown once needs a hand-off and a second channel.

Alternatives considered: B, a temporary password shown once to the admin. C, a temporary password sent by email.

Affects: ADM-OQ-001, BR-018, ADM-EC-001

Source: archive/admin-pages.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-013 One active term

ID: ADM-D-013

Topic: One active term

Question asked: Does the school hold one active term at a time?

Decision: The school holds one active term. The admin closes the current term before another term becomes active.

Reason: It matches the school calendar and keeps the posting list simple. Many active terms let two placement counts run at the same time, and the reports lose one plain term filter.

Alternatives considered: B, many active terms, one for each program. C, many active terms, and each posting names its term.

Affects: ADM-OQ-005, BR-019, ADM-WF-001

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-014 Company account resubmission

ID: ADM-D-014

Topic: Company account resubmission

Question asked: How many times can a rejected company submit again?

Decision: A rejected company can correct the data and submit again, with no limit. Each submission writes an audit row.

Reason: The audit row keeps the history. A closed account loses the employer. A fixed counter adds a number with no benefit.

Alternatives considered: B, one rejection closes the account. C, two tries, then a permanent block.

Affects: BR-020, ADM-WF-002

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-015 Membership scope

ID: ADM-D-015

Topic: Membership scope

Question asked: Can one employer account hold memberships in two companies?

Decision: One employer account holds many memberships, but one active company at a time. A switch needs a new approval.

Reason: One active company keeps the data scope simple and the audit clear. Many active memberships mix company data in one screen. One membership for life blocks a normal job change.

Alternatives considered: B, many active memberships. C, one membership for life.

Affects: BR-021, ADM-OQ-006, ADM-EC-007

Source: archive/role-matrix.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-016 Override scope

ID: ADM-D-016

Topic: Override scope

Question asked: What guard does an admin override need?

Decision: Every admin override needs the same guard as the normal path. A completion override needs both evaluations and the approved minutes.

Reason: One guard for one record. A weaker guard lets an incomplete record pass, and the school cannot defend it at audit.

Alternatives considered: B, the employer evaluation only. C, no guard, only a reason.

Affects: XR-013, BR-022, ADM-OQ-007

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

