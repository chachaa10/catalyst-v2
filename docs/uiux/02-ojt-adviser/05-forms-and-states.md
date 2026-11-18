# OJT Adviser Forms and States

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the four forms, the validation, the data safety, and the states per screen.
The shared form rules live in A6. This file holds the adviser fields and text.

## 2. Form list

| ID | Form | Fields, helpers, and placeholders | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| ADV-FM-001 | Report decision | Decision (approve or reject) · Reason (10-500 on reject) "The week is missing the employer comment." | On submit | "The reason is needed." | Keeps every value. |
| ADV-FM-002 | Evaluation | Five scores (1-5) · Comment (optional, 1000) | On blur and on submit | "Enter a score for each criterion." "The score is between 1 and 5." | Keeps every value. |
| ADV-FM-003 | Completion confirm | Note (optional, 500) | On submit | "The employer has not confirmed." | Keeps every value. |
| ADV-FM-004 | Announcement | Title (3-100) "Week 12 report" · Body (1-2000) · End date (optional, not before today, not after the placement end) | On blur and on submit | "Enter a title." "Enter a message." "The end date is before today." | Keeps every value. |

## 3. Validation timing

- A text field validates on blur and on submit.
- A score validates on change and on submit.
- The first invalid field gets the focus.
- The error summary sits under the title after a failed submit.
- The submit is not disabled. The submit runs and shows the errors.

## 4. Data safety

- A field error keeps every value.
- A form error keeps every value.
- A network error keeps every value.
- A session expiry keeps the draft for 10 minutes.
- A refresh shows the browser warning. The draft is kept for 10 minutes.
- A cancel asks "Discard the changes? [Discard] [Keep editing]".
- The back asks the same.

## 5. States per screen

| Screen | Empty | Loading | Partial | Error | Success | Offline | No permission |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home | "No report waits." | Card skeleton | Banner + retry | "The queue did not load." [Retry] | The queue shows | Banner + read | Full page |
| Placements | "No placement yet." | Table skeleton | Banner + retry | "The placements did not load." [Retry] | The rows show | Banner + read | Full page |
| Placement detail | "The placement is not found." | Panel skeleton | Banner + retry | "The placement did not load." [Retry] | The record shows | Banner + read | Full page |
| Queue | "No report waits." | Table skeleton | Banner + retry | "The queue did not load." [Retry] | The oldest first | Banner + read | Full page |
| Report detail | "The report is not found." | Panel skeleton | Banner + retry | "The report did not load." [Retry] | The decision shows | Banner + read | Full page |
| Evaluation | Blank form | Form skeleton | n/a | "Field errors stay." | The evaluation locks | The write is disabled | Full page |
| Completion | "The employer has not confirmed." | Panel skeleton | n/a | "The completion did not load." [Retry] | The form exists | The write is disabled | Full page |
| Announcements | "No announcement yet. Post one." | Table skeleton | Banner + retry | "The announcements did not load." [Retry] | The announcement shows | Banner + read | Full page |
| Announcement form | Blank form | Form skeleton | n/a | "Field errors stay." | The board updates | The write is disabled | Full page |
| Workload | "No row for this filter." | Table skeleton | Banner + retry | "The report did not load." [Retry] | The rows show | Banner + read | Full page |

## 6. Disabled controls

See 03, section 5. The reason sits next to the control.

## 7. Open questions and risks

- Open: the phone report review. The file viewer works. The decision bar stays at the bottom.
- Risk: the queue of 100 reports. The pagination and the age sort hold it.
