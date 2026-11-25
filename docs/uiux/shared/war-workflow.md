# Weekly Accomplishment Report Design

Status: Approved for a local prototype. No application code.

Open the [WAR prototype](war-prototype.html) in a browser. Try **Start with a draft**, **Start with a signed WAR**, or **Return a wrong total**. The prototype uses sample data and resets when you reload it.

Sources: [LCC workflow](../../shared/lcc-ojt-workflow.md#4-during-ojt) and [school form review](../../shared/lcc-ojt-template-review.md).

## 1. Goal

A student can prepare a Weekly Accomplishment Report (WAR) without rewriting daily notes. An adviser can match recorded hours to one signed report. The supervisor signs on paper and does not need a Catalyst account.

Use the existing Placement screen as the entry point. Show one primary action per view. Keep the private journal apart from submitted WARs.

## 2. Student screens

| Screen | What the student sees | Primary action |
| --- | --- | --- |
| Placement > Weekly reports | Recorded hours, program target, and a list of weeks with date ranges and status. Show only recorded hours in course progress. | Create WAR. Offer **Upload signed WAR** as a secondary action if the student already has a signed copy. |
| WAR draft | Week, trainee, host, department, daily rows, weekly total, and supervisor name and contact. | Review for print. |
| Print review | The weekly total and the layout the supervisor will sign. Show the next step: print, get the signature, then upload. | Download WAR. |
| Signed upload | Week number and dates, one signed PDF, and its name and size. The student can select a week without a Catalyst draft. | Submit signed WAR. |
| Submitted week | Status, submitted file, and any adviser reason or recorded hours. | Upload corrected WAR when returned. No primary action while the adviser checks it. |

### Draft daily work

1. Prefill the trainee and host from the placement. The student checks the week number, dates, and department.
2. The student can add a day or copy a selected journal note into an editable row. Show the source date during selection. Do not attach the journal to the WAR.
3. A row shows the day, date, time worked, accomplishments, and hours worked. Let the student enter more than one time range for a day.
4. The student enters net hours and minutes after breaks. Catalyst adds them for the weekly total. It does not infer worked hours from the time ranges.
5. Give one example: “Cleaned 1 computer.” The student checks past tense and quantities. Do not block a valid task that has no useful quantity.

Save drafts separately from submissions. Show save and error feedback next to the controls. The student can edit or delete the draft. An export does not confirm that anyone signed it.

The printable report follows the school form. Include the supervisor’s name, contact, and space for the signature. Leave the signature empty and omit the draft instructions.

### Submit a signed file

- A student can upload a signed WAR they filled outside Catalyst. Ask for the covered week and file, not the daily rows again.
- Accept one PDF of at most 10 MB per submission. Use the [file rules](../../design/shared/design-decisions.md#sys-dd-004-file-check-without-a-scan). Do not show an uploaded file inline.
- Show **In review** only after Catalyst receives the file. If the upload fails, keep the week selection and show how to try again. Do not list the failed file in the adviser queue.
- Let students submit signed weeks when ready. Several weeks can arrive together as separate reports. There is no weekly deadline or late state.

## 3. Adviser screens

| Screen | What the adviser sees | Primary action |
| --- | --- | --- |
| WAR queue | Assigned students only. Show student, week and dates, arrival date, and revision. Search by student and filter by week. | Open a report from its row. |
| WAR review | Student and week, a download of the signed file, and the history of submissions and decisions. Do not show journal entries or employer comments. | Record hours. Offer **Return for correction** as a secondary action. |

The adviser downloads the PDF and checks the week, supervisor signature, and total. If it passes, the adviser enters the signed total in hours and minutes. The draft total does not fill that field.

If the signed report has the wrong hours, a missing signature, or the wrong week, return it with a specific reason. Example: “The weekly total does not match the daily hours. Correct the total and get the supervisor’s signature again.” The adviser does not substitute a different total for the one on the signed report.

For a data entry error by the adviser, a correction must match the signed copy. Keep the former value, the reason, and the actor in the history. Do not treat this as a change to the signed WAR.

## 4. Status and history

| Status | What it means | What happens to hours |
| --- | --- | --- |
| Draft | The student did not submit a signed file. | None count. |
| In review | The adviser can check a received file. | None count for this submission yet. |
| Returned | The adviser gives a reason. The student can submit a corrected signed file for the same week. | The returned submission does not count. |
| Hours recorded | The adviser records the total from the signed WAR. | It counts once toward the program target. |

Use one WAR record for a placement and reporting week. Keep earlier files and decisions as revisions. A repeated upload does not create a second record for the week. Do not accept a second decision on the same submission.

Journal edits do not change text copied into a WAR. Draft saves, printing, and uploading do not add to recorded hours. A correction to a signed WAR needs a new signed file. Do not edit the earlier file.

## 5. Layout and access

- On a phone, show days in labeled sections below the week and total. Do not make the student scroll a form sideways.
- On a desktop, let the adviser see the file details and decision controls together. On a phone, show the download before the decision controls.
- Put the status in text. Give each time and duration field a visible label. Put errors next to the row or file that caused them.
- Only the student sees their journal and WAR drafts. Only the student and assigned adviser see the signed report in this flow. The Admin sees totals, not these files.

## 6. Acceptance checks

| Case | Expected result |
| --- | --- |
| The student copies a note and later deletes the journal entry. | The WAR row keeps its own text. The adviser cannot open the source note. |
| A student records 8 h and 7 h 30 min for two days. | The print review shows 15 h 30 min. Course progress does not change. |
| A student uploads an outside WAR without a draft. | The adviser receives the selected week and signed file. The student does not enter the tasks again. |
| A signed WAR arrives with a wrong total. | The adviser returns it with a reason. The student submits the corrected, signed PDF. The wrong total never counts. |
| A student retries an upload that Catalyst already received. | Catalyst opens the existing week. It does not count hours twice. |
| A BSIS student has 422 recorded hours and submits a WAR for 8 hours. | Submitting does not open the PEF. It opens when the adviser records the 8 hours. |

Test the print layout with a sample week that has split shifts and long task text. Confirm the approved form and how LCC labels a partial first week. Do not add a deadline to solve a week label question.
