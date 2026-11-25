# OJT Adviser User Stories

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

The [LCC OJT workflow](../shared/lcc-ojt-workflow.md) governs new work. Use the current acceptance checks below where they differ from earlier stories.

## Current Adviser stories

| Story | Goal | Acceptance check |
| --- | --- | --- |
| ADV-US-014 | Share orientation and templates | The student sees the current instructions and templates. The PEF download opens at the course hours target. |
| ADV-US-015 | Clear the initial folder | The adviser clears an assigned student or returns the full checklist with a reason. The same check applies to both placement routes. |
| ADV-US-016 | Check signed WARs and record hours | The adviser can check several weeks in one session. Unsigned reports do not count. A report or replacement cannot count hours twice. |
| ADV-US-017 | Sign the PEF and accept the final report | At 430 recorded hours for BSIS, the PEF opens. The adviser signs before the supervisor evaluates. The adviser accepts or returns the uploaded Narrative Report. |
| ADV-US-018 | Tell students when to bring reports | The adviser can announce an hours check. The platform does not impose a weekly submission deadline or a review timer. |
| ADV-US-019 | Set the school’s program hours target | An adviser can edit the target for an assigned program. Catalyst logs a change and applies it to students who did not complete OJT. |

## 1. How to read the earlier stories

- A story holds one aim, the acceptance checks, and the linked decisions.
- The status is Confirmed or Tentative.
- Each acceptance line is a test.

## 2. Story index

Placements and queue: ADV-US-001 to ADV-US-002.

Weekly reports: ADV-US-003 to ADV-US-006.

Evaluation and completion: ADV-US-007 to ADV-US-008.

Records and notices: ADV-US-009 to ADV-US-013.

## 3. Stories

### ADV-US-001 Read the assigned placements

As an adviser, I want to see the placements where I am the adviser of record, so that I know the students I supervise.

Acceptance: the list holds only placements where the adviser is the adviser of record. A moved placement leaves the old list. The list shows the student, the company, and the approved hours.

Affects: ADV-D-002, BR-033. Status: Confirmed.

### ADV-US-002 Read the weekly report queue

As an adviser, I want a queue of weekly reports, so that I decide each week in turn.

Acceptance: the queue shows the week, the student, the revision count, and the age. The oldest week comes first. The queue holds only the assigned placements.

Affects: ADV-D-001, ADV-D-007, BR-032, BR-038. Status: Confirmed.

### ADV-US-003 Approve a report with no employer comment

As an adviser, I want to approve a report that has no employer comment, so that a silent employer does not block the student.

Acceptance: the approve action works after the week ends. The report shows a note when the comment is empty. The audit row holds the decision.

Affects: ADV-D-003, BR-034. Status: Confirmed.

### ADV-US-004 Reject a report and request a revision

As an adviser, I want to reject a report with a reason, so that the student corrects it.

Acceptance: the reject action holds a reason. The report moves to rejected. The student can upload a new revision.

Affects: ADV-D-004, BR-035. Status: Confirmed.

### ADV-US-005 Review a new revision after a late entry

As an adviser, I want to see a new revision after a late entry, so that the approved hours stay correct.

Acceptance: the late entry creates a new revision. The old revision stays as history. The employer comment and the adviser decision repeat.

Affects: ADV-D-006, BR-037. Status: Confirmed.

### ADV-US-006 Close a week with no report

As an adviser, I want the hours of a week without a report to stay unapproved, so that the hours count only with evidence.

Acceptance: a week without a report shows as missing. The hours of that week do not count. The completion check reads the approved hours only.

Affects: ADV-D-012, BR-042. Status: Confirmed.

### ADV-US-007 Submit an evaluation with five scores

As an adviser, I want to submit one evaluation with five scores, so that the school has the academic view.

Acceptance: the form holds five criteria on a 1 to 5 scale. Each score is needed. The evaluation locks after submission.

Affects: ADV-D-009, BR-040. Status: Confirmed.

### ADV-US-008 Confirm completion after the employer

As an adviser, I want to confirm completion after the employer, so that the completion form carries two signatures.

Acceptance: the confirm action is blocked until the employer confirms. The confirmation records the adviser and the time. The system creates the form after this action.

Affects: ADV-D-010, BR-041. Status: Confirmed.

### ADV-US-009 Read the time entries of a placement

As an adviser, I want to read the time entries, so that I can check the weekly total.

Acceptance: the list shows the date, the minutes, and the employer decision. The adviser cannot edit an entry.

Affects: ADV-D-008, BR-039. Status: Confirmed.

### ADV-US-010 Read a new placement after a move

As an adviser, I want a moved placement to appear in my list, so that the student keeps an adviser.

Acceptance: the new adviser reads the placement after the move. The old adviser loses access. The audit row names the old adviser, the new adviser, and the reason.

Affects: ADV-D-002, ADM-D-010. Status: Confirmed.

### ADV-US-011 Receive the adviser notices

As an adviser, I want three notices by email, so that a new report does not wait.

Acceptance: the system sends a notice for a new weekly report, a new revision, and a placement change. Each notice names the placement.

Affects: ADV-D-013, BR-044. Status: Confirmed.

### ADV-US-012 Read the workload report

As an adviser, I want the workload report, so that I can see my queue.

Acceptance: the report shows the adviser, the section course, the students, the pending reports, the oldest pending report, the pending evaluations, and the completed placements.

Affects: ADV-D-014, BR-045. Status: Confirmed.

### ADV-US-013 Post an announcement

As an adviser, I want to post an announcement to my students, so that one message reaches the whole section course.

Acceptance: the form holds a title, a body, and an optional end date. The announcement reaches the students of the assigned section courses. The system sends one email to each student. The announcement stops at the end date or the placement end.

Affects: ADV-D-016, ADV-D-017, ADV-D-019, BR-047, BR-048, BR-050. Status: Confirmed.

## 4. Stories moved to another role or to shared

## 5. Coverage check against the archive

- 13 stories cover the confirmed decisions.
- All 13 stories carry the Confirmed status.
- No open question blocks a story.
