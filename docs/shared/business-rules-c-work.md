# Business Rules, Part C

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

The [LCC workflow](lcc-ojt-workflow.md) governs these rules. The source lines preserve the history of older rule IDs. A rule marked Retired does not apply to the first release.

## 1. Placement and time rules

### BR-059 Time entry fields

Retired for the first release. Daily work belongs in a private journal or a WAR draft. Do not add separate time entries.

Source: STU-D-009. Affects: STU-WF-002. Date: 2026-11-18.

### BR-060 Sixteen hours a day

Retired for the first release. Do not use this time-entry limit as a WAR rule.

Source: STU-D-009. Affects: STU-WF-002. Date: 2026-11-18.

### BR-061 Upload window

Revised. A student can submit signed WARs without a weekly deadline or late flag.

Source: STU-D-010. Affects: STU-WF-002. Date: 2026-11-18.

### BR-079 Supervisor holds no account

Revised. The supervisor needs no Catalyst account to sign the WAR. The adviser records hours from the signed copy.

Source: EMP-D-010. Affects: XR-015. Date: 2026-11-18.

### BR-034 Employer comment is optional

Retired for the first release. Employer comments are not part of WAR review.

Source: ADV-D-003. Affects: XR-012, ADV-WF-001. Date: 2026-11-18.

### BR-035 Rejection creates a revision

Revised. The adviser returns the signed WAR with a reason. The student submits a corrected signed revision for the same week. Keep the previous revision and decision.

Source: ADV-D-004. Affects: ADV-WF-001, ADV-EC-002. Date: 2026-11-18.

### BR-036 The week runs Monday to Sunday

Revised. The WAR groups work by reporting week. See the [WAR design](../uiux/shared/war-workflow.md). There is no upload window.

Source: ADV-D-005. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-037 Late entry recomputes the hours

Retired for the first release. A journal or draft edit does not change hours from a signed WAR.

Source: ADV-D-006. Affects: ADV-WF-001, ADV-EC-004. Date: 2026-11-18.

### BR-038 No revision limit

A week has no revision limit, and it stays in the queue until a decision.

Source: ADV-D-007. Affects: ADV-EC-002. Date: 2026-11-18.

### BR-042 No report, no count

Revised. Hours count only after the adviser records them from the signed WAR.

Source: ADV-D-012. Affects: ADV-WF-001, ADV-EC-006. Date: 2026-11-18.

## 2. Evaluation and completion rules

### BR-040 Five criteria evaluation

Retired for the first release. Use the school’s PEF. Do not add a portal scoring form.

Source: ADV-D-009. Affects: ADV-WF-002. Date: 2026-11-18.

### BR-041 Employer confirms first

Revised. The adviser signs the PEF first. The supervisor evaluates and signs it. Adviser acceptance of the Narrative Report completes OJT.

Source: ADV-D-010. Affects: ADV-WF-002. Date: 2026-11-18.

### BR-046 Employer scores stay hidden

Retired for the first release. There is no separate adviser evaluation or portal score release.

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

Revised. An approved representative manages the company’s postings and applications. The supervisor signs the WAR and PEF outside Catalyst.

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

Revised. Use the [role workflows](../README.md#2-first-release-guidance) for report scope. Do not create an accreditation report or give Admin individual OJT progress.

Source: ADM-D-004. Affects: XR-004. Date: 2026-11-18.

### BR-027 Four admin notices

The earlier four-notice list does not apply. Route company and representative reviews to the Company Auditor. Route privacy requests as the school directs.

Source: ADM-D-038. Date: 2026-11-25.

### BR-028 Admin global report content

The Admin report shows totals by program, term, and OJT status. Do not include individual hours, student submissions, or individual progress.

Source: ADM-D-038. Date: 2026-11-25.

### BR-029 Audit row content

The audit trail holds one row for each state change and each override. The row holds the actor, the role, the action, the target, the reason, the time, and the outcome.

Source: ADM-D-023. Affects: ADM-OQ-012. Date: 2026-11-18.

### BR-030 Audit retention

The audit trail stays for the term plus one academic year, then moves to the archive.

Source: ADM-D-023. Affects: ADM-OQ-012. Date: 2026-11-18.

### BR-031 School day clock

Show the Admin request arrival date. There is no Admin timer or late flag. This does not change a school-day rule for Employer replies.

Source: ADM-D-038. Date: 2026-11-25.

### BR-043 One school day calendar

There is no adviser review timer. See ADV-D-020.

Source: ADV-D-011. Affects: ADV-D-001. Date: 2026-11-18.

### BR-044 Three adviser notices

The adviser receives three notices by email: a new weekly report, a new revision, and a placement change.

Source: ADV-D-013. Affects: ADV-WF-001. Date: 2026-11-18.

### BR-045 Workload report columns

Revised. Show assigned work that needs review and the arrival date. Do not add a review timer or a separate evaluation queue.

Source: ADV-D-014. Affects: BR-005. Date: 2026-11-18.

### BR-104 Record retention

A placement record, its documents, its evaluations, and its reports move to the archive one academic year after the placement end.

Source: ADM-D-036. Affects: BR-030. Date: 2026-11-18.

### BR-105 Completion form

Retired for the first release. The Narrative Report and the adviser’s decision record completion. Catalyst does not create a separate completion form.

Source: ADM-D-036. Affects: BR-041. Date: 2026-11-18.

### BR-106 Student notices

Revised. Keep the applicable hiring and school notices. Do not send notices for daily time-entry approval or two-party completion.

Source: ADM-D-035. Affects: BR-102. Date: 2026-11-18.

### BR-107 Employer notices

Revised. Keep the applicable hiring and recruitment notices. Do not send employer notices for student time entries, WARs, or Narrative Report decisions.

Source: ADM-D-035. Affects: BR-102. Date: 2026-11-18.
