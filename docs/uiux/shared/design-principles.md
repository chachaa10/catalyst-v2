# Design Principles

Scope: shared (Part A2)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a principle

A principle settles an argument. It names the argument it settles.
If it cannot settle an argument, it is decoration.
Five principles hold. A role file links here and does not restate them.

## 2. Principles

### P1 The next step is always visible

**Rule:** A screen names the one action the user should take. An error names the fix. An empty state names the way out.

**Settles:** "This screen has room for three equal buttons." The primary action wins. The other two become secondary or move to a menu.

**In practice:** The page header holds the primary button. An error sits under the field or at the top of the form and names the fix. An empty state holds one button.

### P2 Feedback never depends on colour

**Rule:** Text and icon carry the meaning. Colour adds emphasis. A red dot alone never means overdue.

**Settles:** "The badge is red, so the user knows." The badge also needs a word. A colour-blind user must read the same message.

**In practice:** Every status label holds a word. Every field error holds an icon and text. The contrast meets WCAG 2.1 AA.

### P3 The record is the truth

**Rule:** The portal shows the record state. The bell points to the record. The read state belongs to the notice, not the record.

**Settles:** "Does the bell hold the record status?" No. The record holds the status. The bell holds the notice and its read time.

**In practice:** A notice changes the record. The bell shows the notice and a count. The record shows the status.

**Revised by:** SYS-UX-075.

### P4 One primary action per screen

**Rule:** A screen holds one filled button. Other actions are secondary, a text link, or a row action.

**Settles:** "Publish and Close are both important." The principle says one is primary. Close moves to the menu.

**In practice:** The filled button sits at the right of the page title. A destructive action sits in the menu or at the end of the form. It is never the filled button.

### P5 Phone first for the student, desk first for the staff

**Rule:** The student flow works at 360 px. The staff flow uses the desk width. Draw the role's main device first.

**Settles:** "Which layout do we draw first?" The main device of the role. The student phone comes first. The admin desk comes first.

**In practice:** Every screen holds a phone layout and a desk layout. The phone layout is not a squeezed desk layout.

## 3. How a principle settles an argument

| Argument | Principle | Answer |
| --- | --- | --- |
| Three equal buttons on one screen | P1, P4 | One primary. The others become secondary. |
| A red dot marks an overdue record | P2 | Add the word "Overdue". |
| Add a bell for notices | P3 | No. The record and the email carry the notice. |
| Publish and Close sit side by side | P4 | Publish is primary. Close moves to the menu. |
| Draw the desk layout first | P5 | Draw the role's main device first. |

## 4. Open questions and risks

- No open question.
- Risk: a screen with two real primary actions. The design must split the screen or move one action to the record page.
