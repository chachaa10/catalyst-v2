# Feedback System

Scope: shared (Part A4)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the feedback patterns and the rules for their use.
A role register links here and writes only the message text that is unique.
An action with no complete feedback is a silent interaction.

## 2. The four moments

Every action shows four moments.

| Moment | Target | What the user sees |
| --- | --- | --- |
| Acknowledge | 0.1 s | The button shows a pressed state. The row shows a selected state. The field shows a focus ring. |
| Progress | After 1 s | A spinner in the button, a progress bar, a skeleton, or a line that names the work. |
| Outcome | When the work ends | A toast, an inline message, a banner, a success page, or an error page. |
| Next step | With the outcome | The next action, a link to the record, a retry, or an undo. |

A fast action shows the outcome at once and skips the spinner.
A wait under 1 s shows no spinner. The pressed state covers it.
Every action in a role register holds these four moments.
An entry with a missing field is Incomplete and counts as a silent interaction.

## 3. Pattern list

| Pattern | Use | Duration | Dismissal | Screen reader |
| --- | --- | --- | --- | --- |
| Inline message | A hint or a result that belongs to a field or a section | Until the field changes | With the field | Linked by `aria-describedby` |
| Field error | A validation failure under the field | Until the value is valid | With the fix | Focus moves to the first invalid field |
| Toast | A completed action, success or failure | 5 s success, 8 s info, error stays | Close button, or the timer | `role=status` polite, `role=alert` assertive for an error |
| Banner | A page-level condition: offline, pending approval, deadline passed, read-only | Until closed or the condition clears | Close button | `role=status` |
| Modal | A destructive confirmation or a blocking decision | Until a choice | A button, or Esc when the choice is optional | `role=dialog`, focus trap, labelled title |
| Button state | Every button: normal, hover, pressed, focus, disabled, loading | Instant | With the state | `aria-busy` and `aria-disabled` |
| Spinner | A wait with no known length | Until the work ends | With the work | A text label, "Saving" |
| Progress bar | A wait with a known length: upload, import | Until the work ends | With the work | `role=progressbar` with a value |
| Skeleton | The first load of a page or a list | Until the data arrives | With the data | A text label, "Loading students" |
| Badge and counter | A status word or a count on a row, a tab, or a filter | Until the state changes | With the state | The word or the count is in the text |
| Empty state | No records or no results | Until a record exists | With the record | A heading and one line |
| Confirmation dialog | A destructive action or a state change with a reason | Until a choice | A button | Focus on the title, then the description |
| Undo bar | A reversible action | 10 s | The timer, or Undo | `role=status` |
| Success page | The end of a long flow: application sent, offer accepted | Until the user leaves | A link | A heading |
| Error page | A whole-screen failure: 500, not found, no permission | Until the user leaves | A link | A heading |

## 4. Pattern choice rules

| Situation | Pattern |
| --- | --- |
| A field holds a bad value | Field error under the field |
| A section holds a hint | Inline message |
| An action completes | Toast |
| An action fails and the fix is not in a field | Toast that stays |
| The page holds a condition that affects all of it | Banner |
| The user must decide before the work continues | Modal |
| A delete or a state change needs a reason | Confirmation dialog |
| The wait has no known length | Spinner |
| The wait has a known length | Progress bar |
| The page loads for the first time | Skeleton |
| The list holds no records | Empty state |
| A row holds a status | Badge |
| A tab or a filter holds a count | Counter |
| The action is reversible | Undo bar |
| A long flow ends | Success page |
| The page cannot load | Error page |
| A control is disabled | Reason text next to the control |

A toast never carries a field error.
A modal never carries a success message.
A banner never carries a field error.
An error page never carries a form.

## 5. Duration and dismissal

| Feedback | Duration | Dismissal |
| --- | --- | --- |
| Success toast | 5 s | Close button, or the timer |
| Info toast | 8 s | Close button, or the timer |
| Error toast | Until closed | Close button only |
| Banner | Until closed or the condition clears | Close button |
| Modal | Until a choice | A button, or Esc when the choice is optional |
| Field error | Until the value is valid | With the fix |
| Undo bar | 10 s | The timer, or Undo |
| Success page | Until the user leaves | A link |
| Skeleton | Until the data arrives | With the data |
| Slow message | After 10 s of loading | With the data |

A toast pauses its timer on hover and on keyboard focus.
A toast does not stack more than three. The oldest closes first.
A toast sits at the top right on a desk and at the top on a phone.
A toast never covers the primary button.

## 6. Screen reader announcement

- A toast uses `role=status` and `aria-live=polite`.
- An error uses `role=alert` and `aria-live=assertive`.
- A field error links to the field by `aria-describedby`.
- A form error moves the focus to the first invalid field.
- A loading state names the work in text, not only in a spinner.
- A progress bar uses `role=progressbar` and `aria-valuenow`.
- A modal uses `role=dialog`, `aria-modal=true`, and a labelled title.
- A modal traps the focus and returns it to the trigger on close.
- A banner uses `role=status`.
- An undo bar uses `role=status`.
- The announcement does not steal the focus, except the form error.
- One action makes one error announcement. If a field error exists, the toast does not repeat it.
- No message relies on colour, position, or an icon alone.

## 7. Success and error

| | Success | Error |
| --- | --- | --- |
| Tense | Past: "The offer was sent." | Past: "The offer was not sent." |
| Content | What happened and the next step | What failed, why, and the fix |
| Tone | Calm and brief | Calm and direct. No blame. |
| Duration | 5 s | Until closed |
| Icon | A check | An alert |
| Colour | Green | Red |
| Focus | No move | The first invalid field, or the error summary |

A warning names what may happen and offers the choice.
An info message names a fact and the next step.
A message never says "Oops", "Invalid", or "Error occurred".
A message never blames the user.

## 8. What never auto-dismisses

- An error of any kind.
- A banner.
- A modal.
- A field error.
- A message that needs a decision.
- A data-loss warning.
- A legal or privacy notice.

## 9. Open questions and risks

- Risk: a phone keyboard covers the toast. The toast sits above the keyboard and below the top bar.
- Risk: a field error and a toast announce the same failure. The rule holds one error announcement per action.
- Risk: a toast timer runs while the user reads a long message. The timer pauses on hover and on focus.
