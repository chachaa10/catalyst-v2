# Auditor Forms and States

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the 3 forms, the validation, and the states per screen.
The shared form rules live in A6. This file holds the auditor fields and text.

## 2. Form list

| ID | Form | Fields | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| AUD-FM-001 | Decision | Decision (approve or reject) · Reason (10-500) · Failed item (licence, registration, MOA, program, or term) | On submit | "The reason is needed." "Name the failed item." | Keeps every value. |
| AUD-FM-002 | Conflict declaration | Link (10-500) · Note (optional, 500) | On submit | "Describe the link." | Keeps every value. |
| AUD-FM-003 | Claim | Confirmation | On submit | "The case is already claimed." "The case needs 2 school days." | n/a |

## 3. Validation timing

- The decision validates on submit.
- The failed item shows on a rejection only.
- The first invalid field gets the focus.
- The error summary sits under the title after a failed submit.
- The submit is not disabled. The submit runs and shows the errors.

## 4. Data safety

- A field error keeps every value.
- A form error keeps every value.
- A network error keeps every value.
- A session expiry keeps the draft for 10 minutes.
- A refresh shows the browser warning. The draft is kept.

## 5. States per screen

| Screen | Empty | Loading | Partial | Error | Success | Offline | No permission |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Case queue | "No case waits." | Table skeleton | Banner + retry | "The queue did not load." [Retry] | The rows show | Banner + read | Full page |
| Case detail | "The case is not found." | Panel skeleton | Banner + retry | "The case did not load." [Retry] | The record shows | Banner + read | Full page |
| Decision form | Blank form | Form skeleton | n/a | "Field errors stay." | "Case decided." | The write is disabled | Full page |
| Conflict declaration | Blank form | Form skeleton | n/a | "Field errors stay." | "Conflict declared." | The write is disabled | Full page |
| Compliance report | "No case for this filter." | Table skeleton | Banner + retry | "The report did not load." [Retry] | The rows show | Banner + read | Full page |

## 6. Disabled controls

See 03, section 4. The reason sits next to the control.

## 7. Open questions and risks

- Open: the conflict on a claimed case.
- Risk: the evidence file. A large file shows the progress.
