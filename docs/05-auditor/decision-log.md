# Company Auditor Decision Log

Role: Company Auditor
Last updated: 2026-11-25
Status: Confirmed

## 1. How to read a decision

- Each decision holds the question, the answer, the reason, and the alternatives.
- A decision never leaves this log.
- A changed decision becomes Revised and links to the new entry.
- The status is Confirmed, Tentative, or Revised.
- The Source line names an archive file when the item came from the archive.

## 2. Decision index

| ID | Topic | Status |
| --- | --- | --- |
| [AUD-D-001](#aud-d-001-auditor-purpose-and-success-measure) | Auditor purpose and success measure | Confirmed |
| [AUD-D-002](#aud-d-002-the-case-assignment) | The case assignment | Confirmed |
| [AUD-D-003](#aud-d-003-the-evidence-set) | The evidence set | Confirmed |
| [AUD-D-004](#aud-d-004-the-decision) | The decision | Confirmed |
| [AUD-D-009](#aud-d-009-review-request-ownership) | Review Request ownership | Confirmed |
| [AUD-D-010](#aud-d-010-corrections-and-renewal) | Corrections and renewal | Confirmed |
| [AUD-D-011](#aud-d-011-conditional-recruitment) | Conditional recruitment | Confirmed |

## 3. Decisions

### AUD-D-001 Auditor purpose and success measure

ID: AUD-D-001

Topic: Auditor purpose and success measure

Question asked: What purpose does the Company Auditor role serve, and how does the school measure success?

Decision: The auditor verifies a company and its evidence for one program and one term. Success means no case waits more than three school days for an auditor decision.

Reason: The case needs one decider and one measure. A MOA check alone leaves the licence unchecked. The company approval belongs to the admin.

Alternatives considered: B, the MOA only. C, the company approval.

Affects: BR-084, AUD-WF-001

Source: none

Date: 2026-11-18

Status: Confirmed

### AUD-D-002 The case assignment

ID: AUD-D-002

Topic: The case assignment

Question asked: Who assigns a case to an auditor?

Decision: The admin assigns each case to one auditor. The auditor sees the assigned cases only. The admin can reassign with a reason.

Reason: One owner for each case and a clear audit. A shared queue gives two possible deciders. A program map needs one more table and one more rule.

Alternatives considered: B, a shared queue. C, one program for each auditor.

Affects: BR-085, ADM-D-019

Source: archive/role-matrix.md

Date: 2026-11-18

Status: Confirmed

### AUD-D-003 The evidence set

ID: AUD-D-003

Topic: The evidence set

Question asked: Which records does the case hold?

Decision: The case holds the business licence, the registration, the signed MOA, and the program and term data.

Reason: It matches the employer upload and gives one evidence set. The MOA alone ignores the company identity. A full company dump sends student data to the auditor.

Alternatives considered: B, the MOA only. C, every company and placement record.

Affects: BR-086, EMP-D-003

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### AUD-D-004 The decision

ID: AUD-D-004

Topic: The decision

Question asked: How does the case end?

Decision: The auditor approves or rejects with a reason. A rejection names the failed item. The accreditation starts at approval and ends at the term end.

Reason: A named item gives the employer a clear fix. Approve only has no refusal path. A score adds a rating that the school does not use.

Alternatives considered: B, approve only. C, a score.

Affects: BR-087, BR-088, AUD-WF-001

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### AUD-D-005 The missing assignment

ID: AUD-D-005

Topic: The missing assignment

Question asked: Who assigns a case when no auditor holds it?

Decision: The admin assigns a case within two school days. The dashboard shows each unassigned case. After two school days, any auditor can claim it.

Reason: It keeps one owner and adds a fallback. A free claim gives a race. No fallback can wait forever.

Alternatives considered: B, a free claim. C, wait for the admin.

Affects: BR-089, AUD-EC-001

Source: none

Date: 2026-11-18

Status: Confirmed

### AUD-D-006 The term end

ID: AUD-D-006

Topic: The term end

Question asked: What happens when the term ends before the decision?

Decision: The case closes unapproved. The employer opens a new case for the next term.

Reason: It keeps the term rule clean. A late approval has no period. A term extension changes the school calendar for one case.

Alternatives considered: B, a late approval. C, a term extension.

Affects: BR-090, AUD-EC-003

Source: none

Date: 2026-11-18

Status: Confirmed

### AUD-D-007 The auditor notices

ID: AUD-D-007

Topic: The auditor notices

Question asked: Which notices does the auditor receive?

Decision: The auditor receives three notices by email: a new assigned case, a reassigned case, and an expiry warning at 30 days.

Reason: The expiry warning gives time before a company loses its accreditation. Two notices miss it. A daily digest hides an urgent case.

Alternatives considered: A, two notices. C, a daily digest.

Affects: BR-091, AUD-OQ-003

Source: none

Date: 2026-11-18

Status: Confirmed

### AUD-D-008 The conflict of interest

ID: AUD-D-008

Topic: The conflict of interest

Question asked: What is the conflict of interest rule?

Decision: The auditor declares a link to the company. The admin reassigns the case with a reason.

Reason: It keeps one decider and a clear record. A note leaves a biased decision. No rule leaves no guard.

Alternatives considered: B, a note. C, no rule.

Affects: BR-092, AUD-EC-002

Source: none

Date: 2026-11-18

Status: Confirmed

### AUD-D-009 Review Request ownership

Decision: Use **Review Request** in the app for one registration check or one accreditation decision. Registration review is company-wide. Accreditation review is for one program and term.

The Admin can assign an owner. An authorized auditor can read company evidence in an unclaimed request and claim it at any time. No assignment or decision timer applies. The first assignment or claim wins.

An auditor can read but cannot change an unclaimed request. Record each file read. Only the assigned auditor can decide. An auditor who declares a conflict loses access, cannot claim the same request, and sends it back to the Admin for reassignment.

Reason: A review needs one accountable decision owner. The auditor can examine the company evidence before taking the work. The evidence does not include student records.

Revises: AUD-D-001, AUD-D-002, and AUD-D-005. The earlier time targets and the two-day claim delay no longer apply.

Date: 2026-11-25. Status: Confirmed.

### AUD-D-010 Corrections and renewal

Decision: Return an unclear, incomplete, or expired document with the item name and reason. The submitter replaces that item in the same request. Keep the old version and decision history. A correction does not need the Admin to reopen the request.

Use rejection when the company does not meet the school’s criteria. Keep the existing Admin reopen process for a rejection. When a term ends, close any unfinished accreditation request for that term. Do not close a registration request just because the term ends.

A new term needs a new accreditation decision. The company can reference unchanged evidence that is still valid. A change to the legal name or registration number needs new proof review. A contact email or phone change does not.

Reason: Correctable files should not need a new request. Accreditation should not carry forward without a decision for the new term.

Revises: AUD-D-003 and AUD-D-004 for evidence correction and renewal. The auditor still decides the evidence and accreditation.

Date: 2026-11-25. Status: Confirmed.

### AUD-D-011 Conditional recruitment

Decision: A company with verified registration and an approved Employer representative can recruit where school policy allows it. Apply the usual account, membership, program, and term checks. A suspended company cannot recruit.

An eligible company can publish, take applications, interview, and make conditional offers while the MOA or accreditation is missing, pending, expired, or rejected. A rejection does not itself suspend recruitment. Show the actual status for the program and term, but do not show private evidence or the auditor’s notes.

A student can respond to a conditional offer and keep other applications open. The student can confirm the choice after the MOA and accreditation are valid. Confirmation withdraws the other open applications under BR-055. The student still needs all four placement clearance items and the adviser’s clearance to start.

Reason: The company can recruit without a promise that the student can start. The student can keep looking when the company cannot yet host.

Revises: BR-070 and the posting gate in EMP-D-003. Adds a conditional response before the confirmation in BR-055. It does not change the clearance gate in STU-D-016.

Date: 2026-11-25. Status: Confirmed.

## 4. Revised and replaced decisions
