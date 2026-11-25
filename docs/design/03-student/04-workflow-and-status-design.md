# Student Workflow and Status Design

Role: Student

Status: First-release design summary

Use the [Student workflows](../../03-student/03-workflows-and-status-flows.md) for the full steps. The status labels here describe what a student sees. They are not database states or route names.

## 1. How to read a workflow

Each flow shows what the student can do, what blocks the next action, and who can remove that block.

## 2. Workflow list

| Design | Workflow | Result |
| --- | --- | --- |
| STU-WD-001 | Apply and answer an offer | The student chooses a company. Work cannot start yet. |
| STU-WD-002 | Log hours and report the week | The student sees the hours the adviser records from signed WARs. |
| [STU-WF-003](../../03-student/03-workflows-and-status-flows.md#stu-wf-003-request-a-placement-and-get-clearance) | Get placement clearance | The adviser clears the student to start. |
| [STU-WF-004](../../03-student/03-workflows-and-status-flows.md#stu-wf-004-finish-ojt) | Finish OJT | The adviser accepts the Narrative Report. |

## 3. Workflow detail

### 3.1 STU-WD-001 Apply and answer an offer

1. Show why the student can or cannot apply. Check enrollment, term, year level, placement, and posting availability.
2. Ask for a resume and adviser-signed endorsement letter. Name the employer and the files before the student consents to share them.
3. Let the student answer an open offer. If they accept, withdraw their other open applications. Show that the student still needs clearance.
4. Send both placement routes to the adviser’s initial folder check. The signed company acceptance form is part of that folder on either route.

### 3.2 STU-WD-002 Log hours and report the week

1. Let the student write private daily notes and copy selected text into a WAR draft.
2. Let the student print a WAR for signature or submit a WAR that they already completed and signed outside Catalyst.
3. Show a signed submission as in review. Do not count hours until the adviser records the signed total.
4. If the adviser returns a WAR, show the reason and let the student submit a corrected signed copy. Keep the earlier revision.

See the [WAR design](../../uiux/shared/war-workflow.md) for draft screens, signed uploads, and adviser review. There is no weekly upload deadline.

## 4. Status sets and transitions

| Record | What the student sees | Next action |
| --- | --- | --- |
| Application or offer | Current hiring decision, offer deadline if open | Answer the offer or follow the employer’s next step |
| Placement before clearance | Folder check or correction needed | Submit the full set or correct it as the adviser directs |
| Active placement | Adviser clearance and recorded hours | Work and submit signed WARs |
| Weekly report | Draft, In review, Returned, or Hours recorded | Finish the draft, check the reason, or see the recorded hours |
| Narrative Report | File in review, returned with a reason, or accepted | Correct a returned report. Acceptance completes OJT. |

## 5. Failure paths

| Problem | What to show |
| --- | --- |
| The offer expires | The application returns to the shortlist. The student cannot accept the expired offer. |
| The adviser returns the initial folder | Show the reason. The student corrects and resubmits the full set. |
| The signed WAR is missing or incorrect | The week adds no hours. If the signed total is wrong, the student needs a corrected copy and a fresh signature. |
| An upload fails | Keep the last saved record. Let the student try the upload again. |
| The program target is unknown or the student falls below it | Keep new PEF downloads and final acceptance closed. Keep any signed PEF. |
| The final report needs correction | Show the adviser’s reason. OJT stays open until the adviser accepts the report. |
