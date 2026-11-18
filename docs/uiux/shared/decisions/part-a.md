# UI/UX Decisions: Part A

Scope: shared (Part A)
Last updated: 2026-11-18
Status: Draft

## 1. How to read a decision

Each entry holds the ID, the topic, the question, the decision, the reason, the alternatives, the traces, the affects, the date, and the status.
A later change marks the old entry Revised and links to the new entry.
No entry is deleted.

## 2. Decisions

### SYS-UX-001 Users and devices

- **Topic:** Users and devices
- **Question asked:** Who uses the portal, on what device, and on what link?
- **Decision:** The student uses a phone first at 360 px on mobile data. The employer uses a desktop for review and a phone for a decision. The admin and the auditor use a desktop. The adviser uses both. The design holds a slow 3G link.
- **Reason:** The student works at home and at the company site. The staff work at a desk. A phone layout for the staff would waste the desk space.
- **Alternatives considered:** One desktop layout for all. One phone layout for all. Both fail one group.
- **Traces to:** SYS-DD-001, ADM-US-001, ADV-US-001, STU-US-001, EMP-US-001, AUD-US-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layout files.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-002 Language

- **Topic:** Language
- **Question asked:** Which language does the portal use?
- **Decision:** English only, always. Simple words and short sentences. No Filipino layer in this release.
- **Reason:** The plan fixes English. One language keeps the messages and the records consistent.
- **Alternatives considered:** English with a Filipino layer. Filipino only. Both add work and split the message set.
- **Traces to:** SYS-DD-001, the role charters.
- **Affects:** docs/uiux/shared/microcopy-and-tone.md, all message templates.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-003 Peak load

- **Topic:** Peak load
- **Question asked:** What load must the UI hold at the peak?
- **Decision:** 500 imported students, a 100-report queue, and an application list near the deadline. Lists use pagination and filters. Bulk work shows partial results.
- **Reason:** The term start is the peak. A list that loads 500 rows at once fails on a slow link.
- **Alternatives considered:** Load all rows. No filters. Both fail the peak.
- **Traces to:** ADM-US-004, ADV-US-002, EMP-US-003.
- **Affects:** docs/uiux/shared/data-display-patterns.md, the admin import, the adviser queue, the employer review.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-004 Access standard

- **Topic:** Access standard
- **Question asked:** Which access standard does the portal meet?
- **Decision:** WCAG 2.1 AA. Text, icon, and position carry the meaning. No feedback relies on colour alone.
- **Reason:** A public school portal serves users with low vision or colour blindness. Colour alone fails them.
- **Alternatives considered:** WCAG A. No standard. Both leave a user without the message.
- **Traces to:** SYS-DD-001, the role charters.
- **Affects:** docs/uiux/shared/accessibility.md, all feedback patterns.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-005 The next step is always visible

- **Topic:** The next step is always visible
- **Question asked:** Which rule settles a screen with competing actions?
- **Decision:** The screen names one action. An error names the fix. An empty state names the way out.
- **Reason:** A user in a hurry must know what to do next.
- **Alternatives considered:** Equal buttons. A help link. Both make the user think.
- **Traces to:** SYS-UX-001, SYS-UX-004.
- **Affects:** docs/uiux/shared/feedback-system.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-006 Feedback never depends on colour

- **Topic:** Feedback never depends on colour
- **Question asked:** Can colour alone carry a status?
- **Decision:** No. Text and icon carry the meaning. Colour adds emphasis.
- **Reason:** Some users have colour blindness. A colour-blind user must read the same message.
- **Alternatives considered:** Colour plus a tooltip. The tooltip is hidden.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/feedback-system.md, docs/uiux/shared/component-library.md, docs/uiux/shared/accessibility.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-007 The record is the truth

- **Topic:** The record is the truth
- **Question asked:** Does the portal add an in-app inbox or a bell?
- **Decision:** No. The record state and the email carry the event. The portal holds no unread counter.
- **Reason:** The plan excludes an in-app inbox. A second inbox would hold a status that the record does not.
- **Alternatives considered:** A bell with a read state. It adds a second source of truth.
- **Traces to:** SYS-DD-001, the planning notification rules.
- **Affects:** docs/uiux/shared/notification-experience.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Revised by SYS-UX-075.

### SYS-UX-008 One primary action per screen

- **Topic:** One primary action per screen
- **Question asked:** How many filled buttons may a screen hold?
- **Decision:** One. Other actions are secondary, a text link, or a row action.
- **Reason:** Two filled buttons split the attention and hide the next step.
- **Alternatives considered:** Two primary buttons. A floating action button. Both hide the next step.
- **Traces to:** SYS-UX-001.
- **Affects:** docs/uiux/shared/component-library.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-009 Phone first for the student, desk first for the staff

- **Topic:** Phone first for the student, desk first for the staff
- **Question asked:** Which layout do we draw first for a role?
- **Decision:** The role's main device. The student phone comes first. The admin desk comes first. The employer holds both.
- **Reason:** The student works on a phone. The staff work at a desk.
- **Alternatives considered:** Desk first for all. Phone first for all. Both fail one group.
- **Traces to:** SYS-UX-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-010 Identity and name

- **Topic:** Identity and name
- **Question asked:** Whose brand does the portal carry?
- **Decision:** La Concepcion College. The product name is "Catalyst Internship Portal". The phone short name is "Catalyst OJT". The product mark stands in until the school supplies a logo.
- **Reason:** The portal is the school's record. The employer must see the school, not a vendor.
- **Alternatives considered:** A neutral product brand. A company brand. Both hide the school.
- **Traces to:** SYS-DD-001, SYS-UX-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-011 Colour roles

- **Topic:** Colour roles
- **Question asked:** Which colour marks which meaning?
- **Decision:** Blue marks action. Orange marks attention at 2% of the screen at most. Green marks success. Amber marks warning. Red marks danger. Colour never carries the meaning alone.
- **Reason:** One action colour and one attention colour keep the screen calm.
- **Alternatives considered:** A multi-colour palette. A colour-only status. Both fail the calm and the access rule.
- **Traces to:** SYS-UX-004, SYS-UX-006.
- **Affects:** docs/uiux/shared/component-library.md, docs/uiux/shared/feedback-system.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-012 Dark mode

- **Topic:** Dark mode
- **Question asked:** Does the portal ship one theme or two?
- **Decision:** Both. The portal follows the system setting. A manual switch sits in the account menu.
- **Reason:** The tokens exist. A student at night gets a dark screen.
- **Alternatives considered:** Light only. Dark only. Both fail a user.
- **Traces to:** SYS-UX-004.
- **Affects:** all role layouts, docs/uiux/shared/accessibility.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-013 Tone

- **Topic:** Tone
- **Question asked:** How does the portal speak?
- **Decision:** Calm and respectful. Second person. No slang, no emoji, no exclamation mark.
- **Reason:** The student is an adult. A calm message lowers the pressure.
- **Alternatives considered:** Friendly and casual. Formal and cold. Both fail one group.
- **Traces to:** SYS-UX-002.
- **Affects:** docs/uiux/shared/microcopy-and-tone.md, all messages.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-014 Type

- **Topic:** Type
- **Question asked:** Which type and size does the portal use?
- **Decision:** Libre Franklin. Body at 16 px or more. Four sizes plus caption.
- **Reason:** A phone reader needs a large body. A table scrolls or drops a column.
- **Alternatives considered:** 12 px body. A second font. Both fail the phone.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/component-library.md, docs/uiux/shared/data-display-patterns.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-015 Imagery

- **Topic:** Imagery
- **Question asked:** Which images does the portal use?
- **Decision:** No stock photos and no decorative art. The product mark is the only image. The sign-in page holds one calm panel.
- **Reason:** A photo slows the phone and adds nothing to the record.
- **Alternatives considered:** A hero photo. An illustration set. Both add weight.
- **Traces to:** SYS-UX-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-016 The four moments

- **Topic:** The four moments
- **Question asked:** What does every action show, and when?
- **Decision:** Acknowledge within 0.1 s. Progress after 1 s. Outcome in plain words. Next step. A fast action shows the outcome at once.
- **Reason:** A user must know the action arrived and what happens next.
- **Alternatives considered:** A spinner on every action. No progress. Both fail the fast and the slow action.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/feedback-system.md, all role registers.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-017 The pattern ladder

- **Topic:** The pattern ladder
- **Question asked:** Which pattern carries which situation?
- **Decision:** A field problem sits under the field. A completed action shows a toast. A page-level condition shows a banner. A blocking decision shows a modal. A whole-screen failure shows an error page.
- **Reason:** The pattern matches the scope of the problem. A toast cannot hold a field error.
- **Alternatives considered:** A toast for every message. A modal for every message. Both hide the context.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/feedback-system.md, docs/uiux/shared/component-library.md, all role registers.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-018 Duration and dismissal

- **Topic:** Duration and dismissal
- **Question asked:** How long does each feedback stay?
- **Decision:** A success toast stays 5 s. An info toast stays 8 s. An error never auto-dismisses. A banner stays until closed. A modal waits for a choice. An undo bar stays 10 s.
- **Reason:** A slow reader needs time. An error needs a fix.
- **Alternatives considered:** 2 s for all. No auto-dismiss for all. Both fail one case.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/feedback-system.md, docs/uiux/shared/motion-and-timing.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-019 Screen reader

- **Topic:** Screen reader
- **Question asked:** How does a screen reader announce the feedback?
- **Decision:** A toast uses role=status and polite. An error uses role=alert and assertive. A form error moves the focus to the first invalid field. A loading state names what loads.
- **Reason:** A screen reader cannot see a colour or a border.
- **Alternatives considered:** Visual feedback only. A single live region for all. Both miss the error.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/feedback-system.md, docs/uiux/shared/accessibility.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-020 Undo

- **Topic:** Undo
- **Question asked:** Which action gets an undo?
- **Decision:** Only a reversible action gets an undo bar. A state change with a reason has no undo. The recovery is a new action with a reason. A delete holds a confirmation and a 10 s undo.
- **Reason:** A state change with a reason is a record, not a slip.
- **Alternatives considered:** Undo for every action. No undo. Both fail one case.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/feedback-system.md, all role registers.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-021 Disabled controls

- **Topic:** Disabled controls
- **Question asked:** How does a disabled control explain itself?
- **Decision:** Every disabled control shows the reason and the way to enable it. The reason sits next to the control, not in a tooltip.
- **Reason:** A phone user cannot hover. A grey button hides the cause.
- **Alternatives considered:** A tooltip. A grey button with no text. Both hide the cause.
- **Traces to:** SYS-UX-005, SYS-UX-009.
- **Affects:** docs/uiux/shared/feedback-system.md, docs/uiux/shared/component-library.md, all role forms.
- **Date:** 2026-11-18
- **Status:** Confirmed

## 3. Revised decisions

None yet.
