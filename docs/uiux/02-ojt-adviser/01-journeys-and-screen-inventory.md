# OJT Adviser Journeys and Screen Inventory

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. Role context

- The adviser is a teacher. The role holds the placements where the adviser is the adviser of record.
- The device is both. The desk for the report review, the phone for a check.
- The load is weekly. The queue reaches 100 reports.
- The pressure is the queue, the completion, and the announcements.
- The tech comfort is moderate.
- The language is English.
- The adviser does not read the company documents.
- The employer comment is visible. The employer scores stay hidden until the adviser submits.

## 2. User journeys

### J1 Review the report queue

1. Open the Home.
2. Click "Review the oldest".
3. Read the file and the employer comment.
4. Approve, or reject with a reason.
5. The next report opens.

The adviser feels the queue move: the count falls by one and the next report is ready.
The success names the decision and the next report.

### J2 Check a placement

1. Open the Placements.
2. Filter by the student or the company.
3. Open the placement.
4. Read the time entries and the reports.

The adviser sees the hours and the reports in one place.
The success shows the record and the tabs.

### J3 Submit the evaluation

1. Open the placement.
2. Open the evaluation.
3. Enter the five scores and the comment.
4. Save the draft, or submit.
5. The form locks after the submit.

The adviser sees the draft safe and the scores clear.
The success shows "Evaluation submitted" and the employer scores.

### J4 Confirm the completion

1. Open the completion.
2. Read the approved minutes and the two summaries.
3. Confirm.

The adviser sees the employer confirmation and the minutes.
The success tells the student.

### J5 Post an announcement

1. Open the Announcements.
2. Create an announcement.
3. Enter the title, the body, and the end date.
4. Save.
5. Edit or remove it later.

The adviser sees the audience and the end date.
The success shows the board and the queued emails.

### J6 Export the workload

1. Open the workload report.
2. Filter by the section course.
3. Export.

The adviser sees the queue size and the oldest report.
The success starts the download.

## 3. Screen inventory

| ID | Screen | Group | Main action |
| --- | --- | --- | --- |
| ADV-SC-001 | Home | Home | Open the oldest report |
| ADV-SC-002 | Placements | Placements | Filter, open |
| ADV-SC-003 | Placement detail | Placements | Open the evaluation or the completion |
| ADV-SC-004 | Weekly report queue | Reports | Sort, open |
| ADV-SC-005 | Weekly report detail | Reports | Approve, reject, download |
| ADV-SC-006 | Evaluation form | Placements | Save draft, submit |
| ADV-SC-007 | Completion confirm | Placements | Confirm |
| ADV-SC-008 | Announcements | Announcements | Create, edit, remove |
| ADV-SC-009 | Announcement form | Announcements | Save, remove |
| ADV-SC-010 | Workload report | Workload | Filter, export |

## 4. Entry points

- The sign-in opens the Home.
- The side nav holds Home, Placements, Reports, Announcements, and Workload.
- The bell holds the notices.
- The account menu holds the theme switch and the sign-out.
- A deep link checks the adviser of record.
- A placement opens the evaluation and the completion.

## 5. Parked items

- A bulk approve action. Each report takes one decision.
- A message to one student. The announcement reaches the section course.
- A company document view. The adviser holds no access.
