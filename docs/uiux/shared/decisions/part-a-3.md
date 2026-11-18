# UI/UX Decisions: Part A, part 3

Scope: shared (Part A7)
Last updated: 2026-11-18
Status: Draft

## 1. How to read a decision

Each entry holds the ID, the topic, the question, the decision, the reason, the alternatives, the traces, the affects, the date, and the status.
A later change marks the old entry Revised and links to the new entry.
No entry is deleted.

## 2. Decisions

### SYS-UX-035 The shell

- **Topic:** The shell
- **Question asked:** What holds the frame of every screen?
- **Decision:** A top bar, a side navigation, and a content panel. The top bar holds the mark, the role, the theme switch, and the account menu.
- **Reason:** The frame stays the same, so the user learns it once.
- **Alternatives considered:** A top-only navigation. A per-screen frame. Both make the user re-learn.
- **Traces to:** SYS-UX-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-036 The phone navigation

- **Topic:** The phone navigation
- **Question asked:** How does each role move on a phone?
- **Decision:** The student and the employer use a bottom bar with five items. The admin, adviser, and auditor use a drawer.
- **Reason:** Five items fit 360 px. Eight do not.
- **Alternatives considered:** A side navigation on the phone. A drawer for all. Both hide the main items.
- **Traces to:** SYS-UX-009.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, the student and employer layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-037 The page anatomy

- **Topic:** The page anatomy
- **Question asked:** What is the order of a page?
- **Decision:** Title, one line, the primary action, the tabs, then the content. The action sits at the right on a desk and under the title on a phone.
- **Reason:** The user reads the title, the reason, and the action in one pass.
- **Alternatives considered:** The action at the bottom. The action in the top bar. Both hide the action.
- **Traces to:** SYS-UX-005, SYS-UX-008.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-038 Breakpoints and widths

- **Topic:** Breakpoints and widths
- **Question asked:** Which screen sizes does the design hold?
- **Decision:** Phone, tablet, and desk sizes. Side navigation 240 px on the desk, 72 px on the tablet. Content 1200 px at most.
- **Reason:** A form line that is too wide is hard to read. A table needs the desk width.
- **Alternatives considered:** One width for all. A 1400 px form. Both fail the read.
- **Traces to:** SYS-UX-001.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-039 Phone content rules

- **Topic:** Phone content rules
- **Question asked:** How does a screen change on a phone?
- **Decision:** One column, a 16 px gutter, a card in place of a table, a full-width primary action, and a sticky action bar.
- **Reason:** The phone holds one column and one action.
- **Alternatives considered:** A squeezed desk. A hidden table. Both fail the phone.
- **Traces to:** SYS-UX-009.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-040 Back and breadcrumb

- **Topic:** Back and breadcrumb
- **Question asked:** How does the user go back?
- **Decision:** A breadcrumb on the desk and a back arrow on the phone. The browser back works on both. A back action never loses typed data.
- **Reason:** A phone user needs a visible back. A lost draft is a failure.
- **Alternatives considered:** The browser back only. A breadcrumb on the phone. Both fail one case.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-041 Keyboard

- **Topic:** Keyboard
- **Question asked:** Can every action be done by keyboard?
- **Decision:** Yes. The focus ring is 2 px. A skip link sits first. Esc closes a dialog. The focus returns to the trigger.
- **Reason:** A keyboard user must finish the work.
- **Alternatives considered:** Mouse only. A focus ring on some controls. Both stop the user.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/component-library.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-042 Screen reader

- **Topic:** Screen reader
- **Question asked:** How does a screen reader read a page?
- **Decision:** One h1, landmarks, a label on every field, a table header, alt text on the mark, and a live region.
- **Reason:** A page without landmarks is a wall of text.
- **Alternatives considered:** Visual structure only. It hides the page from a screen reader.
- **Traces to:** SYS-UX-004, SYS-UX-019.
- **Affects:** docs/uiux/shared/accessibility.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-043 Contrast

- **Topic:** Contrast
- **Question asked:** Which contrast does the portal hold?
- **Decision:** 4.5:1 for text, 3:1 for large text and a UI line, and no meaning from colour alone. Both themes pass.
- **Reason:** A grey label can look fine and still fail the ratio.
- **Alternatives considered:** A visual check. It misses the ratio.
- **Traces to:** SYS-UX-004, SYS-UX-006.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/brand-and-visual-identity.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-044 Text and zoom

- **Topic:** Text and zoom
- **Question asked:** How does the page hold a zoom?
- **Decision:** Body text at 16 px. The page works at 200% zoom. The page reflows at 320 px.
- **Reason:** Zoom in must not lose content.
- **Alternatives considered:** A fixed width. It clips at zoom.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/layout-navigation-responsive.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-045 Touch

- **Topic:** Touch
- **Question asked:** How large is a touch target?
- **Decision:** 44 px. Two targets sit 8 px apart. The phone bottom bar is 56 px.
- **Reason:** A thumb misses a 24 px icon.
- **Alternatives considered:** A 32 px target. It fails the thumb.
- **Traces to:** SYS-UX-004, SYS-UX-009.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/component-library.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-046 Motion

- **Topic:** Motion
- **Question asked:** How does the portal move?
- **Decision:** It follows prefers-reduced-motion. No auto-play, no parallax, and a fade under 200 ms.
- **Reason:** Motion can make a user sick.
- **Alternatives considered:** A short animation for all. It ignores the setting.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/motion-and-timing.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-047 Time limits

- **Topic:** Time limits
- **Question asked:** What happens when the session ends?
- **Decision:** A warning at 25 minutes. The user gets 5 minutes to extend. The draft is kept.
- **Reason:** A sudden logout loses the work.
- **Alternatives considered:** A sudden logout. A longer session. Both fail one case.
- **Traces to:** SYS-UX-004, SYS-UX-009.
- **Affects:** docs/uiux/shared/accessibility.md, docs/uiux/shared/content-states.md, all role forms.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-048 The timing table

- **Topic:** The timing table
- **Question asked:** How long does each motion take?
- **Decision:** Press and focus at once. Hover 120 ms. Fade 200 ms. Panel 250 ms. Drawer 300 ms. Toast out 150 ms.
- **Reason:** A slow interface feels broken. A fast one feels direct.
- **Alternatives considered:** 500 ms for all. No motion. Both fail one case.
- **Traces to:** SYS-UX-016.
- **Affects:** docs/uiux/shared/motion-and-timing.md, docs/uiux/shared/component-library.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-049 The motion language

- **Topic:** The motion language
- **Question asked:** How does a change move?
- **Decision:** A toast fades in and rises 8 px. A dialog fades in and scales from 0.98 to 1. A drawer slides from the left. A page does not slide.
- **Reason:** Motion explains where a thing came from.
- **Alternatives considered:** A slide for every change. A zoom for every change. Both distract.
- **Traces to:** SYS-UX-016.
- **Affects:** docs/uiux/shared/motion-and-timing.md, docs/uiux/shared/component-library.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-050 Never animate

- **Topic:** Never animate
- **Question asked:** Which motion is banned?
- **Decision:** No bounce, no spring, no shake, no auto-play, no parallax, and no page transition.
- **Reason:** A shake and a bounce add noise. A page transition hides the load.
- **Alternatives considered:** A playful motion set. It distracts and can make a user sick.
- **Traces to:** SYS-UX-004.
- **Affects:** docs/uiux/shared/motion-and-timing.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-051 Reduced motion in practice

- **Topic:** Reduced motion in practice
- **Question asked:** What changes under reduced motion?
- **Decision:** A slide becomes a fade or no motion. The spinner becomes the text "Loading". The skeleton stops the shimmer. The toast still appears.
- **Reason:** The setting is a need, not a taste.
- **Alternatives considered:** Ignore the setting. It can make a user sick.
- **Traces to:** SYS-UX-046.
- **Affects:** docs/uiux/shared/motion-and-timing.md, docs/uiux/shared/accessibility.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-052 Loading timing

- **Topic:** Loading timing
- **Question asked:** When does a loading state appear?
- **Decision:** A skeleton on the first load. A spinner after 1 s. A slow message after 10 s.
- **Reason:** A flash of a spinner is noise. A long wait needs a word.
- **Alternatives considered:** A spinner from the first moment. No slow message. Both fail one case.
- **Traces to:** SYS-UX-016.
- **Affects:** docs/uiux/shared/motion-and-timing.md, docs/uiux/shared/content-states.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-053 Hover and focus timing

- **Topic:** Hover and focus timing
- **Question asked:** How fast does a hover or a focus change?
- **Decision:** Hover 120 ms. Focus at once. A pressed state at once.
- **Reason:** The focus must show at once. A hover can ease.
- **Alternatives considered:** Animate the focus ring. It hides the focus.
- **Traces to:** SYS-UX-004, SYS-UX-041.
- **Affects:** docs/uiux/shared/motion-and-timing.md, docs/uiux/shared/component-library.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

## 3. Revised decisions

None yet.
