# UI/UX Decisions: Part A, continued

Scope: shared (Part A5 to A6)
Last updated: 2026-11-18
Status: Draft

## 1. How to read a decision

Each entry holds the ID, the topic, the question, the decision, the reason, the alternatives, the traces, the affects, the date, and the status.
A later change marks the old entry Revised and links to the new entry.
No entry is deleted.

## 2. Decisions

### SYS-UX-022 Message shape

**Topic:** Message shape

**Question asked:** What does every message hold?

**Decision:** The fact, the cause, and the next step. A success uses the past tense. An error names the fix. A warning names the risk and the choice.

**Reason:** A message that stops at the fact leaves the user without a move.

**Alternatives considered:** A bare status word. A long explanation. Both fail the next step.

**Traces to:** SYS-UX-013.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, all role messages.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-023 Five templates

**Topic:** Five templates

**Question asked:** How many message templates does the portal hold?

**Decision:** Five: success, error, warning, confirmation, and empty state. Each holds a title, one line, and one action.

**Reason:** A template keeps the tone and the shape across five roles.

**Alternatives considered:** A message per screen, written from scratch. It drifts in tone.

**Traces to:** SYS-UX-013.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, all role messages.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-024 Words

**Topic:** Words

**Question asked:** Which words does the portal use?

**Decision:** "You" for the user. "The school" for the school. "The portal" for the system. No "the system", no "user", and no "invalid".

**Reason:** A plain word reaches a student on a phone in a hurry.

**Alternatives considered:** Technical words. A formal register. Both slow the reader.

**Traces to:** SYS-UX-002, SYS-UX-013.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, all role messages.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-025 Button labels

**Topic:** Button labels

**Question asked:** How does a button name its action?

**Decision:** A verb and an object. "Save changes". "Send offer". "Approve report". No "OK", "Submit", or "Yes".

**Reason:** The label names the result before the click.

**Alternatives considered:** "OK". "Submit". Both hide the result.

**Traces to:** SYS-UX-005.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, docs/uiux/shared/component-library.md, all role forms.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-026 Sentence case and punctuation

**Topic:** Sentence case and punctuation

**Question asked:** Which case and punctuation does the portal use?

**Decision:** Sentence case for headings, labels, and buttons. No all caps, no exclamation mark, no ellipsis, and no semicolon.

**Reason:** Weight and colour carry the emphasis. Punctuation does not.

**Alternatives considered:** Title case. All caps. Both shout.

**Traces to:** SYS-UX-013.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, all role messages.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-027 One word per action

**Topic:** One word per action

**Question asked:** Does a role keep its own word for an action?

**Decision:** No. "Approve" stays "Approve". "Reject" stays "Reject". "Remove" stays "Remove".

**Reason:** A user who holds two roles must not learn two words for one action.

**Alternatives considered:** A word per role. It splits the meaning.

**Traces to:** SYS-UX-013.

**Affects:** docs/uiux/shared/microcopy-and-tone.md, all role messages.

**Date:** 2026-11-18

**Status:** Confirmed

### SYS-UX-028 The eight states

- **Topic:** The eight states
- **Question asked:** How many states does a component hold?
- **Decision:** Eight: normal, hover, pressed, focus, disabled, loading, error, and success. A component that cannot hold a state shows n/a.
- **Reason:** A state that nobody designs becomes a surprise.
- **Alternatives considered:** Three states. It misses the keyboard and the failure.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/component-library.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-029 Button kinds

- **Topic:** Button kinds
- **Question asked:** Which button kinds does the portal use?
- **Decision:** Primary, secondary, ghost, and danger. One primary per screen. Danger is filled only in a confirmation dialog.
- **Reason:** The filled button marks the main action. Danger never becomes the main action.
- **Alternatives considered:** A single button style. A red primary. Both hide the main action.
- **Traces to:** SYS-UX-008.
- **Affects:** docs/uiux/shared/component-library.md, all role screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-030 Form rules

- **Topic:** Form rules
- **Question asked:** How is a form built?
- **Decision:** Label on top, 48 px input, 44 px button, helper text under the label, error under the field, a marker on a field that the user must fill, and no placeholder as a label. Validation on blur and on submit.
- **Reason:** A label that stays visible helps a phone user and a screen reader.
- **Alternatives considered:** A placeholder label. Validation on every keystroke. Both lose the label or the patience.
- **Traces to:** SYS-UX-004, SYS-UX-009.
- **Affects:** docs/uiux/shared/component-library.md, all role forms.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-031 Table rules

- **Topic:** Table rules
- **Question asked:** How is a table built?
- **Decision:** Header on the subtle surface, 1 px lines, no zebra, 56 px rows, a row menu, a checkbox for bulk, and a card on a phone.
- **Reason:** A calm table reads faster than a striped one. A phone card keeps the facts.
- **Alternatives considered:** Zebra stripes. A squeezed table on a phone. Both add noise.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/component-library.md, docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-032 Status labels

- **Topic:** Status labels
- **Question asked:** How does a status show?
- **Decision:** A word and a small icon. The colour adds emphasis. No dot alone.
- **Reason:** A colour-blind user must read the status.
- **Alternatives considered:** A coloured dot. A colour word. Both fail the access rule.
- **Traces to:** SYS-UX-006.
- **Affects:** docs/uiux/shared/component-library.md, all role screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-033 Dialogs

- **Topic:** Dialogs
- **Question asked:** What may a dialog hold?
- **Decision:** A title, one line, two buttons, and one short field. Never a long form. Cancel left, action right, Esc closes unless the user must choose, focus trap.
- **Reason:** A long form in a dialog hides the page and the back button.
- **Alternatives considered:** A dialog for every form. A page for every decision. Both fail one case.
- **Traces to:** SYS-UX-005, SYS-UX-008.
- **Affects:** docs/uiux/shared/component-library.md, all role forms.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-034 Menus

- **Topic:** Menus
- **Question asked:** What does a row menu hold?
- **Decision:** The secondary actions. The destructive action sits at the end, after a line.
- **Reason:** The row holds the primary action. The menu holds the rest.
- **Alternatives considered:** Every action in the row. A menu for the primary action. Both hide the main action.
- **Traces to:** SYS-UX-008.
- **Affects:** docs/uiux/shared/component-library.md, all role tables.
- **Date:** 2026-11-18
- **Status:** Confirmed

## 3. Revised decisions

None yet.
