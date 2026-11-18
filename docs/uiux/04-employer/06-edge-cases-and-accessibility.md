# Employer Edge Cases and Accessibility

Role: Employer
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the failure paths and the access needs for the employer.
The shared edge rules live in Part A. This file holds the employer answer.

## 2. Edge cases

| Edge case | The employer sees | The rule |
| --- | --- | --- |
| The pending account | The waiting page. | The case link is the only action. |
| The offer expires | "The offer expired." | The student cannot accept. The employer sends a new offer. |
| The posting edit after an application | "The posting holds an application." | The edit disables. The employer closes and creates a new posting. |
| The MOA expires | "The MOA is not valid." | The publish disables. The employer uploads a new MOA. |
| The completion before the evaluation | "The evaluation is missing." | The confirm disables. |
| The second membership | "You hold an active membership." | The join disables. |
| The phone decision | The decision bar. | The bar stays at the bottom. |
| The student withdraws | The application state. | The employer sees the state and the reason. |
| The offer deadline | The countdown. | The bell and the email. |
| Double click | One decision. | The button disables. |
| Back | The list with the filter. | The back after a save returns. |
| Refresh | The browser warning. | The draft is kept. |
| Two tabs | The conflict banner. | The version check. |
| Session expiry | The modal. | The draft is kept. |
| Slow upload | The progress bar. | The file stays. The retry. |
| Wrong file | "Choose a PDF, JPG, or PNG file." | The file is not kept. |
| Two people | The conflict. | The version check. |
| Two jobs | The role switch. | The active role holds the permission. |
| Lost link | The offline banner. | The read stays. The write disables. |
| Reconnect | The toast. | "You are back online." |
| Large list | The pagination. | 20 rows on the desk, 10 on the phone. |
| The phone | The cards. | One column. |

## 3. Device and accessibility needs

- The desk holds the review. The phone holds the decision.
- The keyboard reaches every action. The focus ring is 2 px. The skip link sits first.
- The screen reader reads the table headers, the form labels, and the live regions.
- The page works at 200% zoom.
- The contrast passes in both themes. Orange is never a text colour.
- The touch target is 44 px on the phone.
- The desk content is 1200 px at most. The form is 720 px at most.
- The table becomes a card on the phone.
- The decision bar stays at the bottom on the phone.

## 4. Open questions and risks

- Open: the phone decision. The decision bar stays at the bottom.
- Risk: the posting edit after the first application. The edit disables.
- Risk: the waiting page. The employer sees the case link only.
