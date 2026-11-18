# Auditor Edge Cases and Accessibility

Role: Company Auditor
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the failure paths and the access needs for the auditor.
The shared edge rules live in Part A. This file holds the auditor answer.

## 2. Edge cases

| Edge case | The auditor sees | The rule |
| --- | --- | --- |
| The case claimed by another | "Another auditor holds it." | The claim disables. |
| The 2 school days | The countdown. | The claim disables. |
| The conflict | The case leaves the queue. | The admin sees the conflict. |
| The evidence incomplete | "The evidence is incomplete." | The approve disables. |
| The stale decision | "The case changed." | The decision reloads. |
| The phone | The queue and the decision. | One column. |
| The report export | The download. | The export. |
| The audit row | The decision writes one row. | The admin reads it. |
| Double click | One decision. | The button disables. |
| Back | The queue. | The back after a decision returns. |
| Refresh | The browser warning. | The draft is kept. |
| Session expiry | The modal. | The draft is kept. |
| Lost link | The offline banner. | The read stays. The write disables. |
| Reconnect | The toast. | "You are back online." |

## 3. Device and accessibility needs

- The desk holds the evidence and the decision.
- The keyboard reaches every action. The focus ring is 2 px. The skip link sits first.
- The screen reader reads the table headers, the form labels, and the live regions.
- The page works at 200% zoom.
- The contrast passes in both themes. Orange is never a text colour.
- The touch target is 44 px on the phone.
- The evidence file opens in a panel.

## 4. Open questions and risks

- Open: the conflict on a claimed case. The case returns to the queue.
- Risk: the evidence file. A large file shows the progress.
