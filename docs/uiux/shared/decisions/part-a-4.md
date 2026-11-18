# UI/UX Decisions: Part A, part 4

Scope: shared (Part A10)
Last updated: 2026-11-18
Status: Draft

## 1. How to read a decision

Each entry holds the ID, the topic, the question, the decision, the reason, the alternatives, the traces, the affects, the date, and the status.
A later change marks the old entry Revised and links to the new entry.
No entry is deleted.

## 2. Decisions

### SYS-UX-054 The state set

- **Topic:** The state set
- **Question asked:** Which states does every screen design?
- **Decision:** Loading, empty, partial, error, success, offline, and slow. The shared states are session expired, no permission, not found, and maintenance.
- **Reason:** A partial load is common on a slow link.
- **Alternatives considered:** Empty and loading only. It leaves the user at a blank page.
- **Traces to:** SYS-UX-003, SYS-UX-016.
- **Affects:** docs/uiux/shared/content-states.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-055 The state layout

- **Topic:** The state layout
- **Question asked:** How does a state look?
- **Decision:** The shell stays. The content panel holds an icon, a title, one line, and one action. A full page replaces the content.
- **Reason:** The user needs the reason and the way out.
- **Alternatives considered:** A blank page. A toast only. Both hide the way out.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/content-states.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-056 Partial data

- **Topic:** Partial data
- **Question asked:** What happens when some records fail?
- **Decision:** A banner above the content names the failure and offers a retry. The loaded rows stay.
- **Reason:** The user can work with the rows that arrived.
- **Alternatives considered:** Hide the whole table. It loses the good rows.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/content-states.md, docs/uiux/shared/data-display-patterns.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-057 Offline

- **Topic:** Offline
- **Question asked:** What happens when the link drops?
- **Decision:** A banner at the top. The loaded data stays readable. A write action is disabled with "You are offline." The typed data is kept.
- **Reason:** The user can still read. A lost draft is a failure.
- **Alternatives considered:** Block the whole page. It stops the read.
- **Traces to:** SYS-UX-016, SYS-UX-009.
- **Affects:** docs/uiux/shared/content-states.md, docs/uiux/shared/feedback-system.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-058 Session expired

- **Topic:** Session expired
- **Question asked:** What happens when the session ends?
- **Decision:** A modal says "Your session ended. Sign in again. Your draft is kept." The sign-in opens in the same tab, and the draft returns.
- **Reason:** A lost draft is a failure.
- **Alternatives considered:** A redirect to sign-in. It loses the draft.
- **Traces to:** SYS-UX-047.
- **Affects:** docs/uiux/shared/content-states.md, docs/uiux/shared/accessibility.md.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-059 No permission and not found

- **Topic:** No permission and not found
- **Question asked:** What does a blocked or missing record show?
- **Decision:** A full page. No permission names the role that can act. Not found names the list.
- **Reason:** The user needs the reason and the way out.
- **Alternatives considered:** A blank 403 or 404. It hides the way out.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/content-states.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-060 Maintenance

- **Topic:** Maintenance
- **Question asked:** What does the portal show during maintenance?
- **Decision:** A full page with the retry and the time of the next check. No form.
- **Reason:** The user must not type into a dead form.
- **Alternatives considered:** Show the form and fail on submit. It wastes the work.
- **Traces to:** SYS-UX-005.
- **Affects:** docs/uiux/shared/content-states.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-061 Filters

- **Topic:** Filters
- **Question asked:** How does a user filter a list?
- **Decision:** A filter bar on the desk, a bottom sheet on the phone. A chip per filter. "Clear all". The URL holds the filters.
- **Reason:** The user must see the active filter.
- **Alternatives considered:** A hidden menu. It hides the filter.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-062 Search

- **Topic:** Search
- **Question asked:** How does search work?
- **Decision:** One box, a 300 ms pause, a clear button, the count, and the no-results state. It searches the name and the ID.
- **Reason:** A search on every keystroke makes the list jump.
- **Alternatives considered:** A search on every keystroke. It jumps.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-063 Sorting

- **Topic:** Sorting
- **Question asked:** How does a list sort?
- **Decision:** One column at a time, an arrow, the newest first by default, and a name column by the last name.
- **Reason:** A list of names sorts by the family name.
- **Alternatives considered:** Sort by the first name. It splits a family.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-064 Pagination

- **Topic:** Pagination
- **Question asked:** How does a long list page?
- **Decision:** 20 rows on the desk, 10 on the phone, a page size of 20, 50, or 100, and the page in the URL.
- **Reason:** A slow link fails on 500 rows.
- **Alternatives considered:** Load all rows. It fails.
- **Traces to:** SYS-UX-003.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-065 Dates and times

- **Topic:** Dates and times
- **Question asked:** How does a date show?
- **Decision:** "12 Nov 2026" and "2:30 PM" in Asia/Manila. A recent item holds a hint, "2 hours ago".
- **Reason:** A reader cannot tell the month from the day in 11/12/2026.
- **Alternatives considered:** A numeric date. It is ambiguous.
- **Traces to:** SYS-UX-002.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-066 Numbers and minutes

- **Topic:** Numbers and minutes
- **Question asked:** How does a number show?
- **Decision:** "1,250" with a comma. "2 h 30 min" for a duration. The report shows the total minutes. No decimals.
- **Reason:** A student reads hours and minutes.
- **Alternatives considered:** "2.5 hours". It needs a conversion.
- **Traces to:** SYS-UX-002.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-067 Names and long text

- **Topic:** Names and long text
- **Question asked:** How does a name show?
- **Decision:** "Juan Dela Cruz" in the page, the sort by the last name, and "Dela Cruz, Juan" in the export. A long cell wraps on the phone.
- **Reason:** Two students can share the start of a name.
- **Alternatives considered:** Cut the name. It loses the person.
- **Traces to:** SYS-UX-002.
- **Affects:** docs/uiux/shared/data-display-patterns.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-068 The channels

- **Topic:** The channels
- **Question asked:** Which channels carry a notice?
- **Decision:** Email, the announcement board, and the record state. No in-app bell.
- **Reason:** The record is the truth. A second inbox would hold a second status.
- **Alternatives considered:** An in-app bell. It adds a second source of truth.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, all role layouts.
- **Date:** 2026-11-18
- **Status:** Revised by SYS-UX-075.

### SYS-UX-069 The email

- **Topic:** The email
- **Question asked:** What does an email hold?
- **Decision:** The fact, the next step, and a link to the record. It does not copy the record.
- **Reason:** The record can change. The link is the truth.
- **Alternatives considered:** The full record in the email. It goes stale.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, all role messages.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-070 The announcement board

- **Topic:** The announcement board
- **Question asked:** How does an announcement reach the user?
- **Decision:** A page with a title, a body, a date, and an author. No comments. The student holds it in the nav.
- **Reason:** The board is a page with a history. A bell hides the history.
- **Alternatives considered:** A bell. It hides the history.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, the student and employer layouts.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-071 The in-app notice

- **Topic:** The in-app notice
- **Question asked:** How does a cross-role change show?
- **Decision:** On the record. The status badge changes, and the list shows the new status. No unread counter.
- **Reason:** The state is the message.
- **Alternatives considered:** An unread mark. It adds a second status.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, all role lists.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-072 The delivery record

- **Topic:** The delivery record
- **Question asked:** Who sees the email status?
- **Decision:** The admin sees the status, the failed count, and a retry. The other roles do not see it.
- **Reason:** The student sees the record. The admin fixes the email.
- **Alternatives considered:** Show the student the email status. It adds a failure the student cannot fix.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, the admin screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-073 The email cap

- **Topic:** The email cap
- **Question asked:** What happens at the email cap?
- **Decision:** The queue holds the notice. The notice is not lost. The admin sees the queue and the next send.
- **Reason:** The student must get the offer.
- **Alternatives considered:** Drop the notice. It loses the offer.
- **Traces to:** SYS-UX-007.
- **Affects:** docs/uiux/shared/notification-experience.md, the admin screens.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-074 Admin navigation groups

- **Topic:** Admin navigation groups
- **Question asked:** Does the admin side nav hold a Settings group?
- **Decision:** No. The design holds six items: Home, Setup, People, Companies, Records, and Output. The matrix sits under People.
- **Reason:** The design fixes the groups. A new group would hide the screen.
- **Alternatives considered:** A Settings group. It adds a group the design does not hold.
- **Traces to:** ADM-SC-001 to ADM-SC-024, SYS-UX-035.
- **Affects:** docs/uiux/shared/layout-navigation-responsive.md, the admin layout.
- **Date:** 2026-11-18
- **Status:** Confirmed

### SYS-UX-075 The in-app bell

- **Topic:** The in-app bell
- **Question asked:** Does the portal hold an in-app bell?
- **Decision:** Yes. A bell in the top bar with a count. The panel holds the last 10 notices. A notice marks read when opened.
- **Reason:** The user states the bell exists. The bell shows the notice in the portal.
- **Alternatives considered:** No bell. A bell that opens the board. Both fail the user's statement.
- **Traces to:** SYS-UX-007, SYS-UX-068, DCR-001.
- **Affects:** docs/uiux/shared/notification-experience.md, docs/uiux/shared/design-principles.md, the shell.
- **Date:** 2026-11-18
- **Status:** Confirmed

## 3. Revised decisions

None yet.
