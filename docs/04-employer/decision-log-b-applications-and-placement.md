# Employer Decision Log, Part B

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## Later decisions

### EMP-D-009 The membership switch

ID: EMP-D-009

Topic: The membership switch

Question asked: What happens to a live placement when the employer switches company?

Decision: The switch waits while a live placement exists. The employer finishes the placement first, or the admin ends it with a reason.

Reason: One approver for each placement. Two companies in one screen mix data. An instant cut leaves the placement with no approver.

Alternatives considered: B, the switch keeps full access. C, the switch ends access.

Affects: BR-078, EMP-OQ-004, ADM-OQ-006

Source: none

Date: 2026-11-18

Status: Confirmed

### EMP-D-010 The supervisor

ID: EMP-D-010

Topic: The supervisor

Question asked: Does the supervisor hold an account?

Decision: The supervisor holds no account. The employer names the supervisor on the placement and approves the hours.

Reason: It matches the archive and keeps one approver. A sixth role adds an account path and a new permission set. A read-only account adds a user with no action.

Alternatives considered: B, the supervisor approves. C, a read-only account.

Affects: BR-079, XR-015

Source: archive/database.dbml

Date: 2026-11-18

Status: Confirmed

### EMP-D-011 The employer password

ID: EMP-D-011

Topic: The employer password

Question asked: How does the employer account start?

Decision: The employer sets the password at registration. The admin approves the account before the first use.

Reason: A person who registers can choose a password. A link adds a step for a user who is already present. A generated password in mail is weak.

Alternatives considered: B, an invitation link. C, a generated password.

Affects: BR-080, EMP-OQ-006

Source: none

Date: 2026-11-18

Status: Confirmed

### EMP-D-012 A rejected case

ID: EMP-D-012

Topic: A rejected case

Question asked: How does a rejected accreditation case return to the employer?

Decision: The admin reopens the case. The employer edits the evidence, and the case returns to submitted.

Reason: One case serves one company, program, and term. A new case duplicates the record. A block stops the company.

Alternatives considered: B, a new case. C, no second try.

Affects: BR-081, EMP-OQ-007

Source: none

Date: 2026-11-18

Status: Confirmed

### EMP-D-013 The interview record

ID: EMP-D-013

Topic: The interview record

Question asked: Which fields does the interview record hold, and what does it change?

Decision: The record holds a date, a time, a mode, a location, and a note. The interview moves the application to the interview state. The employer can reschedule with a new time.

Reason: The student needs a time and a place. A date and a note lose the mode and the place. A state change alone gives the student no detail.

Alternatives considered: B, one date and a note. C, no record.

Affects: BR-082, EMP-US-011

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### EMP-D-014 The offer withdrawal

ID: EMP-D-014

Topic: The offer withdrawal

Question asked: When can the employer withdraw an offer?

Decision: The employer withdraws before the student accepts. The employer writes a reason. The application returns to the shortlist, and the slot frees.

Reason: It matches the archive. A free withdrawal can cancel an accepted offer. No withdrawal leaves a wrong offer stuck.

Alternatives considered: B, a free withdrawal. C, no withdrawal.

Affects: BR-083, EMP-US-013

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

## 4. Revised and replaced decisions
