# Admin Screen Layouts

Role: Admin
Last updated: 2026-11-18
Status: Earlier design for reference

Use these layouts as visual references only. The [current Admin workflows](../../01-admin/03-workflows-and-status-flows.md) exclude company approvals and individual student OJT progress.

## 1. How to read a layout

The 25 screens use seven patterns.
A pattern holds a desk wireframe and a phone wireframe.
The table names each screen, the pattern, the columns or sections, the primary action, and the phone facts.
The shell stays on every screen.
The admin is desk-first. The phone holds the same screen for a check.

## 2. Screen sizes

- The desk is 1024 px and up. The content is 1200 px at most.
- The phone is 360-639 px. The content is one column.
- The table becomes a card on the phone.
- The matrix holds one role at a time on the phone.

## 3. Layouts

### P1 Home

```text
+--------------------------------------------------+
| Home                                  no button   |
| The work that waits                              |
+--------------------------------------------------+
| Active term 2026-2027 · 12 Nov to 20 Dec · 32 d  |
| [Import students] [Create a term] [Open reports] |
+--------------------------------------------------+
| +---------------------+ +---------------------+  |
| | Pending companies   | | Verification cases  |  |
| | 4 · oldest 6 days   | | 7 · oldest 12 days  |  |
| | [Review]            | | [Review]            |  |
| +---------------------+ +---------------------+  |
| +---------------------+ +---------------------+  |
| | Failed notices      | | Data requests       |  |
| | 2 · last 9:12 AM    | | 1 · oldest 2 days   |  |
| | [Review]            | | [Review]            |  |
| +---------------------+ +---------------------+  |
| +---------------------+ +---------------------+  |
| | Placements near end | | Open overrides      |  |
| | 3 · oldest 5 days   | | 0                   |  |
| | [Review]            | | [Review]            |  |
| +---------------------+ +---------------------+  |
+--------------------------------------------------+
```

The phone holds the term strip, then one card per row.

### P2 List

```text
+--------------------------------------------------+
| Terms                            [Create a term] |
| 3 terms · 1 active                               |
+--------------------------------------------------+
| [Search code or name] [State v] [Clear all]      |
| Filters (1)                                      |
+--------------------------------------------------+
| [ ] Code  Name        Start      End       State |
| [ ] 2026  AY 2026-27  12 Nov 26  20 Dec 26 Active|
| [ ] 2025  AY 2025-26  13 Nov 25  19 Dec 25 Closed|
+--------------------------------------------------+
| 3 selected  [Set active] [Close]                 |
| Showing 1-20 of 120            < 1 2 3 >         |
+--------------------------------------------------+
```

The phone holds the title, the action, the search, a "Filters" button, the cards, and the pagination.
A card holds the title, the status, two facts, and the row menu.

### P3 Detail

```text
+--------------------------------------------------+
| Companies > Dela Cruz Trading                    |
| Dela Cruz Trading          [Active]  [Suspend]   |
| A company case from 12 Nov 2026                  |
+--------------------------------------------------+
| [Account] [Documents] [Cases]                    |
+--------------------------------+-----------------+
| Account                        | Key facts       |
| Name, address, contact         | Accreditation   |
| MOA end, programs              | 4 documents     |
|                                | 2 cases         |
|                                | [Audit trail]   |
+--------------------------------+-----------------+
```

The phone stacks the right rail under the main column.
The tabs scroll on one line.

### P4 Form

```text
+--------------------------------------------------+
| Terms > Create a term                            |
| Create a term                                    |
| A term holds the sections and the holidays.      |
+--------------------------------------------------+
| Term details                                     |
| Code *   [______]                                |
| Name *   [______]                                |
| Start *  [12 Nov 2026 v]                         |
| End *    [20 Dec 2026 v]                         |
+--------------------------------------------------+
| [Cancel]                          [Save changes] |
+--------------------------------------------------+
```

The phone holds one column and a sticky save bar.
The save bar holds "Save changes" and "Cancel".
The error summary sits under the title after a failed submit.

### P5 Import

```text
+--------------------------------------------------+
| Students > Import                                |
| Import students                                  |
| Step 1 of 3: Choose a file                       |
+--------------------------------------------------+
| +----------------------------------------------+ |
| | Drop the CSV here, or [Choose a file]        | |
| | CSV only · 5 MB · 9 columns                  | |
| +----------------------------------------------+ |
| [Download the template]                          |
+--------------------------------------------------+
| Step 2: Preview                                  |
| 20 rows · 18 valid · 2 errors                    |
| [Row] [Student ID] [Error]                       |
| [Save valid rows] [Choose another file]          |
+--------------------------------------------------+
| Step 3: Result                                   |
| 18 created · 0 skipped · 2 failed                |
| [Download the error file] [Back to students]     |
+--------------------------------------------------+
```

The phone uses the file picker and the cards.

### P6 Decision dialog

```text
+------------------------------------------+
| Reject this company?                     |
| The employer sees the reason.            |
| Reason * [__________________________]    |
| [Cancel]                 [Reject company]|
+------------------------------------------+
```

The dialog is 560 px on the desk and the full width minus 32 px on the phone.
The danger button repeats the verb.

### P7 Permission matrix

```text
+--------------------------------------------------+
| Permission matrix                [Save changes]  |
| 3 roles · 42 actions                             |
+--------------------------------------------------+
| Resource / Action       | Admin | Adviser | Stu  |
| term: create            | [x]   | [ ]     | [ ]  |
| term: read              | [x]   | [x]     | [ ]  |
+--------------------------------------------------+
```

The phone holds one role at a time with a tab per role.

## 4. The screens

| ID | Screen | Pattern | Columns or sections | Primary action | Phone facts |
| --- | --- | --- | --- | --- | --- |
| ADM-SC-001 | Home | P1 | Six queue cards | None | The term and the cards |
| ADM-SC-002 | Terms | P2 | Code, Name, Start, End, State | Create a term | Code, dates, state |
| ADM-SC-003 | Term form | P4 | Term details | Save changes | The same fields |
| ADM-SC-004 | Sections | P2 | Code, Program, Term, Year | Create a section | Code, program, year |
| ADM-SC-005 | Section form | P4 | Section details | Save changes | The same fields |
| ADM-SC-006 | Section courses | P2 | Section, Course, Adviser | Create a section course | Section, course, adviser |
| ADM-SC-007 | Section course form | P4 | Section, Course, Adviser | Save changes | The same fields |
| ADM-SC-008 | Holidays | P2 | Date, Name, Term | Add a date | Date, name |
| ADM-SC-009 | Students | P2 | ID, Name, Program, Section, Account | Import | Name, program, account |
| ADM-SC-010 | Student form | P4 | Student details | Save changes | The same fields |
| ADM-SC-011 | Student import | P5 | Three steps | Save valid rows | File, counts, result |
| ADM-SC-012 | Staff accounts | P2 | Name, Email, Role, State | Invite | Name, role, state |
| ADM-SC-013 | Staff invitation | P4 | Name, Email, Role | Send invitation | The same fields |
| ADM-SC-014 | Permission matrix | P7 | Resource, action, role | Save changes | One role at a time |
| ADM-SC-015 | Companies | P2 | Name, Status, Accreditation, MOA end | None | Name, status, MOA end |
| ADM-SC-016 | Company detail | P3 | Account, Documents, Cases | Approve or suspend | Status, facts, tabs |
| ADM-SC-017 | Memberships | P2 | Employer, Company, State, Age | None | Employer, company, state |
| ADM-SC-018 | Verification cases | P2 | Company, Program, Term, State, Auditor, Age | None | Company, state, age |
| ADM-SC-019 | Placements | P2 | Student, Company, Adviser, Dates, Minutes, State | None | Student, company, state |
| ADM-SC-020 | Audit trail | P2 | Actor, Role, Action, Target, Reason, Time, Outcome | None | Actor, action, time |
| ADM-SC-021 | Reports hub | P2 | Report name, Rows, Last update | None | Name, rows, update |
| ADM-SC-022 | Report detail | P2 | Columns, Filters, Rows | Export | Rows and filter |
| ADM-SC-023 | Archive | P2 | Type, Date, Record | None | Type, date, record |
| ADM-SC-024 | Data requests | P2 | Student, Type, State, Age | None | Student, type, age |
| ADM-SC-025 | Courses | P2 | Program, Code, Name, Default hours | Save the hours | Program, hours |

## 5. Layout notes

- A list without a create action holds no filled button. The row opens the record.
- The bulk bar appears only when a row is selected.
- The audit trail is read-only.
- The report detail holds the filter bar and the export.
- The company detail holds the status action in the page header.
- The placement detail holds three tabs: the record, the evaluation, and the completion.
- The Courses row holds an inline hours field. The save is per row.
- The phone write is possible, but the desk is the main device.
