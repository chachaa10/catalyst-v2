# Layout, Navigation, and Responsiveness

Scope: shared (Part A7)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the shell, the role navigation, the page anatomy, and the three screen sizes.
A role layout links here and draws only its own screens.

## 2. Screen sizes

| Size | Width | Main user |
| --- | --- | --- |
| Phone | 360-639 px | Student |
| Tablet | 640-1023 px | Adviser and employer |
| Desk | 1024 px and up | Admin and auditor |

The smallest screen is 360 px. The design holds it.
The desk content is 1200 px at most. A form is 720 px at most.

## 3. The shell

The shell holds a top bar, a side navigation, and a content panel.

- The top bar is 64 px on the desk and 56 px on the phone.
- The top bar holds the mark, the role name, the theme switch, and the account menu.
- The side navigation is 240 px on the desk and 72 px of icons on the tablet.
- The phone holds a bottom bar for the student and the employer, and a drawer for the staff.
- The content sits on the subtle ground in a panel.
- The panel holds a 16 px radius and 24 px padding on the desk, and 16 px padding on the phone.

```text
+--------------------------------------------------+
| mark  Catalyst OJT      role   theme   account   |
+----------+---------------------------------------+
| Home     | Breadcrumb                            |
| Setup    | Title                    [Primary]    |
| People   | One line                              |
| ...      | Tabs                                  |
|          | Filter bar                            |
|          | +-----------------------------------+ |
|          | | Content panel                     | |
|          | +-----------------------------------+ |
|          | Showing 1-20 of 120     < 1 2 3 >     |
+----------+---------------------------------------+
```

## 4. Role navigation

| Role | Desk side navigation | Phone |
| --- | --- | --- |
| Admin | Home, Setup, People, Companies, Records, Output | Drawer |
| OJT Adviser | Home, Queue, Placements, Evaluations, Completion, Announcements, Reports | Drawer |
| Student | Home, Postings, Placement, Notices, More | Bottom bar |
| Employer | Home, Postings, Applications, Company, More | Bottom bar |
| Company Auditor | Home, Cases, Account | Drawer |

The admin groups hold these screens:

- Setup: Terms, Sections, Courses, Holidays.
- People: Students, Staff accounts, Invitation, Permission matrix.
- Companies: Companies, Memberships, Verification cases.
- Records: Placements.
- Output: Reports, Archive, Data requests.

The audit trail opens from a record. It is not a nav item.

The student "More" holds Applications, Reports, and Account.
The employer "More" holds Placements, Reports, and Account.

## 5. Page anatomy

A page holds these parts, in this order:

1. The top bar.
2. The breadcrumb on the desk, or the back arrow on the phone.
3. The page header: the title, one line, and the primary action.
4. The tabs, if the page holds them.
5. The filter bar, if the page holds one.
6. The content panel.
7. The pagination or the footer.

The primary action sits at the right of the title on the desk.
It sits under the title as a full-width button on the phone.

A form page holds sections with a heading.
The action bar sits at the end of the form on the desk.
It sticks to the bottom on the phone.

A detail page holds a main column and a right rail of 320 px on the desk.
The rail holds the facts and the secondary actions.
On the tablet the rail moves under the main column.
On the phone the rail stacks.

## 6. Phone rules

- One column.
- A 16 px gutter.
- The table becomes a card.
- The primary action is a full-width button under the title.
- A long form holds a sticky action bar at the bottom.
- The bottom bar is 56 px plus the safe area.
- The drawer opens from the left at 280 px, with a scrim.
- The toast sits under the top bar.
- The dialog is the full width minus 32 px.
- The tabs scroll on one line.
- The filters open in a bottom sheet with "Apply filters".
- The date picker uses the phone picker.
- The file upload uses the phone file picker.

```text
+---------------------------+
| mark  Catalyst OJT  menu  |
+---------------------------+
| < Back                    |
| Title                     |
| One line                  |
| [ Primary action        ] |
| Tabs (scroll)             |
| +-----------------------+ |
| | Card                  | |
| +-----------------------+ |
| +-----------------------+ |
| | Card                  | |
| +-----------------------+ |
| Home Postings ... More    |
+---------------------------+
```

## 7. Tablet rules

- The side navigation holds icons only.
- The content holds two columns for cards.
- A form holds one column.
- A table with four columns or fewer stays a table. A wider table becomes cards.
- The dialog is 560 px.
- The right rail moves under the main column.

## 8. Computer rules

- The side navigation is 240 px.
- The content is 1200 px at most.
- A form is 720 px at most.
- A table uses the full content width.
- A detail page may hold a right rail of 320 px.
- Hover states work. A tooltip may add a hint, but never the only reason for a disabled control.

## 9. Open questions and risks

- Risk: the admin side holds six groups and 25 screens. Each group needs a landing page that names its screens.
- Risk: the student "More" hides Reports. The Home holds a Reports link.
- Risk: the sticky action bar covers the last field. The form holds 80 px of bottom padding.
