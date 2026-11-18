# Business Rules, Part C

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

## 1. Placement and time rules

### BR-059 Time entry fields

A time entry holds a date, a start time, an end time, a break, and a task, and it overlaps no other entry.

Source: STU-D-009. Affects: STU-WF-002. Date: 2026-11-18.

### BR-060 Sixteen hours a day

A time entry covers at most 16 hours in one day.

Source: STU-D-009. Affects: STU-WF-002. Date: 2026-11-18.

### BR-061 Upload window

The weekly report upload opens on the Monday after the week and closes on the next Sunday, and a late upload shows as late.

Source: STU-D-010. Affects: STU-WF-002. Date: 2026-11-18.

### BR-079 Supervisor holds no account

The supervisor holds no account, and the employer approves the hours.

Source: EMP-D-010. Affects: XR-015. Date: 2026-11-18.

### BR-034 Employer comment is optional

The employer comment is optional, and the adviser approves the weekly report after the week ends.

Source: ADV-D-003. Affects: XR-012, ADV-WF-001. Date: 2026-11-18.

### BR-035 Rejection creates a revision

An adviser rejection returns the week to the student as a new revision, and the old revision stays as history.

Source: ADV-D-004. Affects: ADV-WF-001, ADV-EC-002. Date: 2026-11-18.

### BR-036 The week runs Monday to Sunday

A week runs from Monday to Sunday, and the student uploads the report after Sunday.

Source: ADV-D-005. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-037 Late entry recomputes the minutes

A late time entry after approval creates a new revision, and the approved minutes recompute.

Source: ADV-D-006. Affects: ADV-WF-001, ADV-EC-004. Date: 2026-11-18.

### BR-038 No revision limit

A week has no revision limit, and it stays in the queue until a decision.

Source: ADV-D-007. Affects: ADV-EC-002. Date: 2026-11-18.

### BR-042 No report, no count

The hours of a week without a report stay unapproved and do not count toward completion.

Source: ADV-D-012. Affects: ADV-WF-001, ADV-EC-006. Date: 2026-11-18.

## 2. Evaluation and completion rules

### BR-040 Five criteria evaluation

The evaluation holds five criteria on a 1 to 5 scale with equal weight.

Source: ADV-D-009. Affects: ADV-WF-002. Date: 2026-11-18.

### BR-041 Employer confirms first

The employer confirms completion first, the adviser confirms second, and the two confirmations are the signatures.

Source: ADV-D-010. Affects: ADV-WF-002. Date: 2026-11-18.

### BR-046 Employer scores stay hidden

The adviser sees the employer scores only after the adviser submits.

Source: ADV-D-015. Affects: ADV-D-009. Date: 2026-11-18.

### BR-047 Announcement audience

The adviser posts an announcement for the students in the assigned section courses.

Source: ADV-D-016. Affects: BR-033. Date: 2026-11-18.

### BR-048 Announcement delivery

An announcement shows on the portal board, and the system sends one email to each student.

Source: ADV-D-017. Affects: XR-016. Date: 2026-11-18.

### BR-049 Announcement control

The adviser edits and removes an announcement, and each change writes an audit row.

Source: ADV-D-018. Affects: BR-029. Date: 2026-11-18.

### BR-050 Announcement lifetime

An announcement holds a title, a body, and an optional end date, and it stops showing at the end date or the placement end.

Source: ADV-D-019. Affects: ADV-WF-003. Date: 2026-11-18.

### BR-051 Student owns the journey

The student owns the search, the application, and the hour record for one placement.

Source: STU-D-001. Affects: STU-WF-001. Date: 2026-11-18.

### BR-058 Student invitation link

The student account starts from one email invitation link, and the student sets the first password.

Source: STU-D-008. Affects: BR-018, STU-OQ-005. Date: 2026-11-18. Status: Revised. Replaced by BR-065.

### BR-064 Staged student accounts

The import creates the student record and the enrollment, and the admin creates the account in a second action.

Source: ADM-D-025. Affects: ADM-D-011, ADM-US-008. Date: 2026-11-18.

### BR-065 Generated first password

The system generates one password for each student, the invitation link holds no password, and the student sets a new password at first sign-in.

Source: STU-D-013. Affects: BR-058, STU-US-001. Date: 2026-11-18.

### BR-066 Invitation email

The system sends one invitation email for each selected student. The email holds the link, the student ID, and the generated password, and the result reports each row as created, mailed, or skipped.

Source: STU-D-014. Affects: ADM-D-025, ADM-US-027. Date: 2026-11-18.

### BR-067 Employer owns the company work

The employer owns the company record, the postings, the application review, and the hours approval for the own placements.

Source: EMP-D-001. Affects: EMP-WF-002. Date: 2026-11-18.

### BR-062 Data subject request scope

A data subject request covers access and correction, with a decision on deletion, for the student record, the applications, the hours, and the reports.

Source: STU-D-011. Affects: STU-OQ-004. Date: 2026-11-18.

### BR-063 Program change

A program change creates a new enrollment and a new student record, and the old record stays as history.

Source: STU-D-012. Affects: STU-OQ-006. Date: 2026-11-18.

## 3. Document and privacy rules

## 4. Records, reports, and retention rules

### BR-005 Five reports

The system provides five reports: student progress, company engagement, adviser workload, accreditation and compliance, and admin global.

Source: ADM-D-004. Affects: XR-004. Date: 2026-11-18.

### BR-027 Four admin notices

The admin receives four notices by email: a company submission, a membership request, an expiry warning at 30 days, and a data request.

Source: ADM-D-021. Affects: ADM-D-001. Date: 2026-11-18.

### BR-028 Admin global report content

The admin global report shows counts by program, term, company status, and placement status, a completion rate, and the open overrides.

Source: ADM-D-022. Affects: BR-005. Date: 2026-11-18.

### BR-029 Audit row content

The audit trail holds one row for each state change and each override. The row holds the actor, the role, the action, the target, the reason, the time, and the outcome.

Source: ADM-D-023. Affects: ADM-OQ-012. Date: 2026-11-18.

### BR-030 Audit retention

The audit trail stays for the term plus one academic year, then moves to the archive.

Source: ADM-D-023. Affects: ADM-OQ-012. Date: 2026-11-18.

### BR-031 School day clock

The two-school-day clock counts school days only and pauses on weekends, holidays, and term breaks.

Source: ADM-D-024. Affects: ADM-OQ-002, ADM-D-001. Date: 2026-11-18.

### BR-043 One school day calendar

The adviser clock uses the school-day calendar of BR-031.

Source: ADV-D-011. Affects: ADV-D-001. Date: 2026-11-18.

### BR-044 Three adviser notices

The adviser receives three notices by email: a new weekly report, a new revision, and a placement change.

Source: ADV-D-013. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-045 Workload report columns

The adviser workload report shows the adviser, the section course, and the students. It shows the pending reports, the oldest pending report, the pending evaluations, and the completed placements.

Source: ADV-D-014. Affects: BR-005. Date: 2026-11-18.

### BR-104 Record retention

A placement record, its documents, its evaluations, and its reports move to the archive one academic year after the placement end.

Source: ADM-D-036. Affects: BR-030. Date: 2026-11-18.

### BR-105 Completion form

The completion form holds the student, the company, the course, the approved hours, the two evaluation summaries, the adviser and the employer names, and the two confirmation dates.

Source: ADM-D-036. Affects: BR-041. Date: 2026-11-18.

### BR-106 Student notices

The student receives six notices by email: an application change, an offer, an offer reminder, a time entry decision, a report decision, and a completion.

Source: ADM-D-035. Affects: BR-102. Date: 2026-11-18.

### BR-107 Employer notices

The employer receives six notices by email: a new application, an offer answer, a time entry, a report, a completion, and an account decision.

Source: ADM-D-035. Affects: BR-102. Date: 2026-11-18.
