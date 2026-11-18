# Admin Decision Log, Part C

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## Decisions D-017 to D-024

### ADM-D-017 Company suspension

ID: ADM-D-017

Topic: Company suspension

Question asked: What does a company suspension stop, and what happens to live work?

Decision: A suspension stops a new posting, a new application, and a new offer. Live placements continue. The admin gives a reason before a suspension and can reinstate the company.

Reason: The students inside the company must finish their hours. A full stop harms students who did nothing wrong. A profile-only stop does not solve the compliance issue.

Alternatives considered: B, all work stops. C, only the profile stops.

Affects: ADM-OQ-009, BR-023, ADM-WF-002, ADM-EC-009

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-018 Duplicate company

ID: ADM-D-018

Topic: Duplicate company

Question asked: Does the system allow a second company account with the same name and address?

Decision: The system blocks a new company account with the same name and address as an existing company. The employer joins the existing company instead.

Reason: One company record is a school goal. The join path already exists. A merge tool is outside the scope. A free duplicate splits one company across two records.

Alternatives considered: B, allow a duplicate and merge later. C, no check.

Affects: ADM-OQ-008, BR-024, ADM-EC-008

Source: archive/planning.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-019 Override list

ID: ADM-D-019

Topic: Override list

Question asked: Which actions count as an admin override?

Decision: The admin holds six overrides: completion, evaluation reopen, placement end, verification reopen, company suspension, and account deactivation. Each override needs a reason and the normal guard.

Reason: The list matches the archive event list and gives the audit a closed set. A short list leaves a placement end with no power. A wide rule makes every action an override.

Alternatives considered: B, two overrides. C, any admin action.

Affects: ADM-OQ-007, BR-025, BR-022

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-020 Student record fields

ID: ADM-D-020

Topic: Student record fields

Question asked: Which fields does a student record hold, and which can stay empty?

Decision: A student record holds the student ID and the four name parts. It holds the year level, the program, the section course, and one email. The middle name and the extension name can stay empty.

Reason: The school sheet holds the name parts, and a middle name is sometimes absent. The school needs the email for notices. A full-name field breaks the name parts on the school forms.

Alternatives considered: B, the school supplies every field. C, student ID, full name, program, and email only.

Affects: BR-026, ADM-EC-004

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-021 Admin notices

ID: ADM-D-021

Topic: Admin notices

Question asked: Which events send a notice to the admin?

Decision: The admin receives four notices by email: a company submission, a membership request, an expiry warning at 30 days, and a data request.

Reason: ADM-D-001 makes the admin the owner of the exception path. A queue with no notice can wait too long. A daily digest hides an urgent item. No notice breaks the two-school-day measure.

Alternatives considered: B, a daily digest. C, no notice.

Affects: BR-027

Source: none

Date: 2026-11-18

Status: Confirmed

### ADM-D-022 Admin global report

ID: ADM-D-022

Topic: Admin global report

Question asked: Which content does the admin global report hold?

Decision: The report shows counts by program, term, company status, and placement status. It shows a completion rate and the open overrides.

Reason: The report answers the question of what needs attention. A row for each placement repeats the student progress report. Counts with no breakdown hide the problem area.

Alternatives considered: B, one row for each placement. C, counts only.

Affects: BR-028, BR-005

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-023 Audit list and retention

ID: ADM-D-023

Topic: Audit list and retention

Question asked: Which actions enter the audit trail, and how long do the rows stay?

Decision: The audit trail holds one row for each state change and each override. The row holds the actor, the role, the action, the target, the reason, the time, and the outcome. The rows stay for the term plus one academic year, then move to the archive.

Reason: It answers the audit question of who changed this record. A row for each screen visit floods the log. Overrides only leave a company approval with no trace.

Alternatives considered: B, a row for each screen visit. C, overrides only.

Affects: ADM-OQ-012, BR-029, BR-030

Source: archive/requirements.md

Date: 2026-11-18

Status: Confirmed

### ADM-D-024 Two school day clock

ID: ADM-D-024

Topic: Two school day clock

Question asked: Does the two-school-day clock pause on weekends, holidays, and term breaks?

Decision: The clock counts school days only. It pauses on weekends, holidays, and term breaks. The school publishes the calendar.

Reason: It matches the words school days and the school calendar. A plain 48 hours flags a Friday record on Sunday. A weekend-only pause still flags a holiday.

Alternatives considered: B, plain 48 hours. C, pause on weekends only.

Affects: ADM-OQ-002, BR-031, ADM-D-001

Source: none

Date: 2026-11-18

Status: Confirmed
