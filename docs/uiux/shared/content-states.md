# Content States

Scope: shared (Part A10)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the states that every screen can hold.
A screen designs the first seven. The last four are shared.
The shell stays in every state.

## 2. State list

| State | When | Pattern | Action |
| --- | --- | --- | --- |
| Loading | The first load or a wait | Skeleton or spinner | None |
| Empty | No records or no results | Empty state | Clear filters or create |
| Partial | Some records fail | Banner | Retry |
| Error | A load or an action fails | Banner, toast, or error page | Retry or fix |
| Success | A long flow ends | Success page | Next step |
| Offline | The link drops | Banner | Retry |
| Slow | Over 10 s | Slow message | Retry or wait |
| Session expired | The session ends | Modal | Sign in |
| No permission | The role cannot enter | Full page | Back |
| Not found | The record is gone | Full page | Back to the list |
| Maintenance | The portal is down | Full page | Retry |

## 3. Loading

- The shell stays.
- The first load shows a skeleton in the shape of the content.
- A wait after 1 s shows a spinner in the button or the section.
- A known length shows a progress bar.
- After 10 s, the slow message appears.
- The skeleton holds a text label for the screen reader, "Loading students".
- The skeleton holds the same height as the content. The page does not jump.

## 4. Empty

- The panel holds an icon, a title, one line, and one action.
- No records: the line names the reason and the action creates the first record.
- No results: the line names the filter and the action says "Clear filters".
- The empty state replaces the body, not the header.
- The empty state does not blame the user.

## 5. Partial

- A banner above the content says "Some records did not load. [Retry]".
- The loaded rows stay.
- The user can work with the rows that arrived.
- The retry loads the missing part.
- The banner clears when the load is complete.

## 6. Error

- A field error sits under the field.
- An action error shows a toast that stays.
- A page error shows a banner or a full page.
- The error names the fact, the cause, and the fix.
- The error offers a retry or a link to the fix.
- The error does not blame the user.

## 7. Success

- A short action shows a toast.
- A long flow shows a success page with a title, one line, and the next step.
- The success page does not redirect on its own.
- The user chooses the next step.

## 8. Offline

- A banner at the top says "You are offline. The portal retries when the connection returns. [Retry]".
- The loaded data stays readable.
- A write action is disabled with the reason "You are offline."
- The typed data is kept in the form.
- When the link returns, a toast says "You are back online." It stays 5 s.
- The portal does not auto-submit a write. The user retries.

## 9. Slow connection

- After 10 s, a line under the spinner says "This takes longer than usual. [Retry]".
- The user can wait or retry.
- A large upload shows the progress and the line "Keep this page open."
- A slow upload does not cancel on its own.

## 10. Session expired

- A modal says "Your session ended. Sign in again. Your draft is kept."
- The modal holds "Sign in" and "Close".
- If the user closes it, a banner says "Your session ended. [Sign in]".
- The sign-in opens in the same tab.
- The draft returns after sign-in.
- The warning at 25 minutes follows A8.

## 11. No permission

- A full page says "You do not have access to this page. Only an admin can reopen an evaluation. [Back to the placement]".
- The page names the role that can act.
- The page holds no form and no data.
- The navigation stays.

## 12. Not found

- A full page says "This record does not exist or was removed. [Back to the list]".
- The page names the list.
- The page holds no form.

## 13. Maintenance

- A full page says "The portal is under maintenance. The next check is at 2:30 PM. [Retry]".
- The page holds no form.
- The user can sign out.

## 14. Open questions and risks

- Risk: a partial load hides a row that the user needs. The banner names the count.
- Risk: an offline write. The form keeps the data and the user retries.
