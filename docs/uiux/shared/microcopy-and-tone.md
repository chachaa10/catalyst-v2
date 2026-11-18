# Microcopy and Tone

Scope: shared (Part A5)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the voice, the templates, and the words.
A role register uses a template ID and writes only the unique text.
The exact message text lives in the role register.

## 2. Voice and tone

- The tone is calm and respectful.
- The portal speaks to the user as "you".
- The portal uses the active voice.
- A sentence holds 20 words or fewer.
- The portal does not blame the user.
- No "please", no "sorry", and no "oops".
- No jargon. Say "sign in", not "authenticate".
- A message names the fact and the next step.
- The same action uses the same word in every role.

## 3. Message templates

| ID | Use | Shape |
| --- | --- | --- |
| MSG-001 | Success | What happened, then the next step |
| MSG-002 | Error | What failed, why, and the fix |
| MSG-003 | Warning | The risk and the choice |
| MSG-004 | Confirmation | The action, the consequence, and two buttons |
| MSG-005 | Empty state | What is empty, why, and the way out |
| MSG-006 | Field error | The field, the rule, and the fix |
| MSG-007 | Permission denied | The limit and the way out |
| MSG-008 | Offline | The state and the retry |
| MSG-009 | Session expired | The state and the sign-in |
| MSG-010 | Bulk result | The count, the failures, and the fix |

## 4. Success templates

### MSG-001 Success

| Part | Text |
| --- | --- |
| Title | The fact in the past tense |
| Line | The result and the next step |
| Action | A link to the record or the next task |

Example: "Offer sent. The student has 7 days to accept. [View application]"

A toast holds one line: "Changes saved. [View record]"
A success page holds the title, one line, and one action.

## 5. Error templates

### MSG-002 Error

| Part | Text |
| --- | --- |
| Title | What failed |
| Line | Why it failed and the fix |
| Action | Retry, or a link to the fix |

Example: "The offer was not sent. The student already holds an offer. Withdraw the old offer first. [View offers]"

### MSG-006 Field error

Example: "End date needs a date after the start date. Enter a later date."

### MSG-007 Permission denied

Example: "You do not have access to this page. Only an admin can reopen an evaluation. [Back to the placement]"

### MSG-008 Offline

Example: "You are offline. The portal retries when the connection returns. [Retry]"

### MSG-009 Session expired

Example: "Your session ended. Sign in again. Your draft is kept."

### MSG-010 Bulk result

Example: "18 of 20 accounts were created. 2 rows hold a duplicate student ID. Fix the file and import again."

## 6. Warning and confirmation templates

### MSG-003 Warning

Example: "This ends the placement. The student loses access to the time log. [End placement] [Cancel]"

### MSG-004 Confirmation

Example: "Remove this announcement? Students no longer see it. [Remove announcement] [Cancel]"

The action button repeats the verb. It never says "Yes".
The cancel button says "Cancel". It never says "No".

## 7. Empty state templates

### MSG-005 Empty state

| Part | Text |
| --- | --- |
| Title | What is empty |
| Line | Why it is empty and what to do |
| Action | The way out |

Example: "No reports yet. A report appears when the student uploads one. [View the placement]"

A "no results" state names the filter and offers "Clear filters".
An empty list names the reason and one action.

## 8. Words to use and avoid

| Use | Avoid |
| --- | --- |
| you | the user |
| the school | the system, the platform |
| the portal | the application |
| sign in | login |
| sign out | logout |
| remove | delete, for an announcement |
| fix | correct |
| retry | try again |
| upload | submit, for a file |
| draft | unsaved data |
| not yet | none |
| no results | empty |
| 12 Nov 2026 | 11/12/2026 |
| 2:30 PM | 14:30 |

Dates and numbers follow A11.

## 9. Button labels

| Use | Avoid |
| --- | --- |
| Save changes | OK, Submit |
| Send offer | Yes |
| Approve report | Confirm |
| Reject report | No |
| Remove announcement | Delete |
| Reopen evaluation | Reopen |
| Export report | Download |
| Upload file | Choose file |
| Retry | Try again |
| Cancel | Dismiss |
| Back to the list | Back |
| Sign in | Login |
| Sign out | Logout |

A button label holds a verb and an object.
"Continue" is not a label. Use the next step: "Go to documents".

## 10. Sentence case and punctuation

- Headings, labels, and buttons use sentence case.
- No all caps, except an acronym such as OJT.
- No exclamation mark.
- No ellipsis.
- No semicolon. Write two sentences.
- One space after a period.
- A list uses the serial comma: "students, advisers, and employers".

## 11. Open questions and risks

- Risk: a long error message wraps on a phone. The fix sits on its own line.
- Risk: a role invents a new word for an action. The register links to this file.
