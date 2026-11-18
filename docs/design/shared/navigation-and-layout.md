# Navigation and Layout

Scope: shared (Part A10)
Last updated: 2026-11-18
Status: Draft

## 1. Global shell

The shell holds a top bar, a side menu, and a content area.

- The top bar holds the school name, the role, the user menu, and the sign-out button.
- The side menu holds the role screens, in groups.
- The content area holds one page.
- A phone shows the side menu as a drawer (a menu that slides in).
- The shell shows the school time zone next to a time.

## 2. Role homes

| Role | Home | Main blocks |
| --- | --- | --- |
| Admin | Dashboard | The queue counts, the failed notices, the open overrides, the term state |
| OJT Adviser | Queue | The pending reports, the oldest week, the pending evaluations |
| Student | Next step | The current step, the hours, the announcements |
| Employer | Company home | The account state, the postings, the applications, the hours to review |
| Company Auditor | Case queue | The assigned cases, the oldest case, the expiry warnings |

The home holds the next action.
The home holds the counts and the links.
The home does not hold the full record.

## 3. Navigation rules

- The menu holds only the screens that the role can read.
- A screen without permission stays out of the menu.
- The breadcrumb (the small path under the title) shows the role, the section, and the record.
- A back link returns to the list with the same filter.
- A deep link to a record checks the record scope.
- A denied deep link shows the denial page.
- The URL holds the record ID, not the name.
- The browser back button works.
- The filter stays in the URL.

## 4. Page anatomy

1. The title and the status badge.
2. The primary action.
3. The secondary actions in a menu.
4. The summary band with the key facts.
5. The filter bar.
6. The table or the form.
7. The detail panel or the drawer.
8. The audit link.

A form page holds the title, the form, the save bar, and the cancel link.
A detail page holds the summary, the tabs, and the record chain.
A list page holds the filter bar, the table, and the page controls.

## 5. State patterns

| State | Pattern |
| --- | --- |
| Empty | An icon, one sentence, and one action. No fake data. |
| Loading | A grey copy of the layout (a skeleton). No full-page spinner. |
| Error | One sentence, the retry button, and the request id. No stack trace. |
| Success | A toast for a save. A banner for a state change that the user must see. |

A blocked action shows the reason and the next step.
The button is disabled, not hidden, when the reason sits on the page.

## 6. Responsive rules

- The student and the employer use a phone first.
- A table becomes a card list on a phone. The card holds the key fields and the primary action.
- The admin bulk work uses a desktop. A table stays a table at 1024 px and above.
- The adviser queue works on both. The filter bar collapses on a phone.
- A touch target is at least 44 px.
- The form fields stack on a phone.
- The page works at 200% zoom.

## 7. Copy rules

- Use the planning terms: placement, posting, case, announcement.
- Use the active voice.
- The button names the action: "Approve report", not "Submit".
- An error names the field and the fix.
- The empty state names the next step.
- No contraction and no semicolon.
- A date uses the school time zone and the form "18 Nov 2026".
- A minute value shows as "7 h 30 min".

## 8. Open questions and risks

- Risk: A phone table with many columns is hard to read. The card holds the key fields only.
- Risk: The admin menu is long. The menu groups the screens.
- Risk: A deep link to a hidden screen shows a denial. The denial page offers the role home.
- Risk: A status badge uses colour. The badge holds the text for a colour-blind user.
