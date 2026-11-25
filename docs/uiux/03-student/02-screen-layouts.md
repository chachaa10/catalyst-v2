# Student Screen Layouts

Role: Student
Last updated: 2026-11-18
Status: Earlier design for reference

Use these layouts as visual references only. See the [current Student status design](../../design/03-student/04-workflow-and-status-design.md) and [WAR design](../shared/war-workflow.md) for first-release behavior.

## 1. How to read a layout

The 14 screens use five patterns.
A pattern holds a phone wireframe and a desk wireframe.
The phone is the main device. The desk is a wider version of the same order.
The table names each screen, the pattern, the facts, the primary action, and the phone note.

## 2. Layouts

### P1 Home

```text
+---------------------------+
| Good morning, Juan        |
| +-----------------------+ |
| | Next: answer the offer| |
| | 2 days left           | |
| | [Answer the offer]    | |
| +-----------------------+ |
| 486 h of 500 h            |
| [========= ] 97%          |
| Notices: 2 new            |
+---------------------------+
```

The next step card is the primary. The hours ring sits under it.

### P2 Cards

```text
+---------------------------+
| Postings                  |
| [Search] [Filters]        |
| +-----------------------+ |
| | IT Intern             | |
| | Dela Cruz Trading     | |
| | Makati · Hybrid       | |
| | 20 Nov 2026           | |
| +-----------------------+ |
| +-----------------------+ |
| | Data Analyst          | |
| | Santos Foods          | |
| | Pasig · On site       | |
| | 18 Nov 2026           | |
| +-----------------------+ |
+---------------------------+
```

A card holds the title, the company, the location, the mode, and the deadline.
The phone holds one column. The desk holds two columns.

### P3 Detail

```text
+---------------------------+
| < Postings                |
| IT Intern                 |
| Dela Cruz Trading         |
| Makati · Hybrid           |
| 3 slots · 20 Nov 2026     |
| 486 h of 500 h            |
| [Apply]  (sticky)         |
+---------------------------+
```

The sticky action sits at the bottom on the phone.
The desk holds the facts in a main column and a right rail.

### P4 Form

```text
+---------------------------+
| Apply                     |
| Resume * [Choose a PDF]   |
| Cover letter * [Choose]   |
| [x] I accept the consent  |
| [Submit application]      |
+---------------------------+
```

The phone holds one column and a sticky action.
The file picker opens the phone files.

### P5 Upload

```text
+---------------------------+
| Upload the report         |
| Week 12 · 12 Nov - 18 Nov |
| [Choose a PDF]            |
| [Upload report]           |
+---------------------------+
```

The week sits in the title. The file sits under it.

## 3. The screens

| ID | Screen | Pattern | Facts | Primary action | Phone note |
| --- | --- | --- | --- | --- | --- |
| STU-SC-001 | Home | P1 | The next step, the hours, the notices | Answer the next step | The next step first |
| STU-SC-002 | Own record | P3 | ID, name, program, section, email | None | The same facts |
| STU-SC-003 | Postings | P2 | Title, company, location, mode, deadline | None | The cards |
| STU-SC-004 | Posting detail | P3 | The nine fields, the company | Apply | The sticky apply |
| STU-SC-005 | Apply form | P4 | Resume, cover letter, consent | Submit application | The file picker |
| STU-SC-006 | Applications | P2 | Posting, company, state, date | None | The cards |
| STU-SC-007 | Application detail | P3 | State, offer, deadline, withdraw | Accept or decline | The offer and the deadline |
| STU-SC-008 | Placement detail | P3 | Company, adviser, dates, minutes, weeks | Log the time | The hours and the weeks |
| STU-SC-009 | Time entry form | P4 | Date, start, end, break, task | Save the entry | The same fields |
| STU-SC-010 | Report upload | P5 | Week, file | Upload report | The week and the file |
| STU-SC-011 | Announcements | P2 | Title, body, date | None | The title and the date |
| STU-SC-012 | Progress | P3 | Approved, course total, remaining, evaluation | None | The hours and the remaining |
| STU-SC-013 | Data request | P4 | Type, details | Send request | The same fields |
| STU-SC-014 | Program change | P4 | New program, reason | Send request | The same fields |

## 4. Layout notes

- The bottom bar holds Home, Postings, Placement, Notices, and More.
- The More holds the record, the applications, the progress, the requests, and the account.
- The sticky action sits above the bottom bar.
- The phone holds one column.
- The desk holds the same order with two columns for the cards.
