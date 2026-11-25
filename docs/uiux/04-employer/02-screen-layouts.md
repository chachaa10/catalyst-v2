# Employer Screen Layouts

Role: Employer
Last updated: 2026-11-18
Status: Earlier design for reference

Use these layouts as visual references only. Use the [current Employer workflows](../../04-employer/03-workflows-and-status-flows.md) for recruitment. Do not build the older hours review or completion screens.

## 1. How to read a layout

The 18 screens use five patterns.
The desk is the review. The phone is the decision.
The table names each screen, the pattern, the facts, the primary action, and the phone note.

## 2. Layouts

### P1 Home

```text
+--------------------------------------------------+
| Home · Dela Cruz Trading        [Active]         |
| 3 applications wait · 1 offer · 2 time entries   |
+--------------------------------------------------+
| +---------------------+ +---------------------+  |
| | Applications 3      | | Time entries 2      |  |
| | oldest 2 days       | | oldest 1 day        |  |
| | [Review]            | | [Review]            |  |
| +---------------------+ +---------------------+  |
| +---------------------+ +---------------------+  |
| | Offers 1            | | Completion 1        |  |
| | [Review]            | | [Review]            |  |
| +---------------------+ +---------------------+  |
+--------------------------------------------------+
```

The phone holds the account state, then one card per row.

### P2 List

```text
+--------------------------------------------------+
| Postings                          [Create]       |
| [Search] [State v]                               |
+--------------------------------------------------+
| Title          State    Slots  Deadline          |
| IT Intern      Open     3      20 Nov 2026       |
| Data Analyst   Draft    1      18 Nov 2026       |
+--------------------------------------------------+
```

The phone holds the cards. The card holds the title, the state, and the deadline.

### P3 Detail

```text
+--------------------------------------------------+
| Applications > Juan Dela Cruz                    |
| Juan Dela Cruz · IT Intern · 12 Nov 2026         |
| [Interview] [Send offer] [Reject]                |
+--------------------------------+-----------------+
| Student facts                  | Files           |
| Program, year, section         | Resume          |
|                                | Cover letter    |
+--------------------------------+-----------------+
```

The phone holds the facts, the files, and the decision bar.

### P4 Form

```text
+--------------------------------------------------+
| Posting · Create                                 |
| Title * [______]                                 |
| Description * [______]                           |
| Slots * [3]  Deadline * [20 Nov 2026]            |
| [Cancel] [Save draft] [Publish]                  |
+--------------------------------------------------+
```

The phone holds one column and a sticky bar.

### P5 Waiting

```text
+--------------------------------------------------+
| Your account waits                               |
| The admin checks the company and the case.       |
| [View the case]                                  |
+--------------------------------------------------+
```

The waiting page holds no work. The case link is the only action.

## 3. The screens

| ID | Screen | Pattern | Facts | Primary action | Phone note |
| --- | --- | --- | --- | --- | --- |
| EMP-SC-001 | Home | P1 | Account state, next work | None | The account state and the cards |
| EMP-SC-002 | Company profile | P3 | Eight fields | Edit | The facts |
| EMP-SC-003 | Membership | P4 | Company, note | Send request | The same fields |
| EMP-SC-004 | Documents | P2 | Kind, file, dates, state | Upload | The file and the state |
| EMP-SC-005 | Case | P4 | Program, term, evidence | Submit | The same fields |
| EMP-SC-006 | Postings | P2 | Title, state, slots, deadline | Create | Title, state, deadline |
| EMP-SC-007 | Posting form | P4 | Nine fields | Save draft, publish | The same fields |
| EMP-SC-008 | Posting detail | P3 | Posting, state, applications | Publish, close, reopen | The state and the applications |
| EMP-SC-009 | Applications | P2 | Student, posting, state, date | None | Student, state |
| EMP-SC-010 | Application detail | P3 | Student, files, state, offer | Interview, offer, reject | The files and the decision |
| EMP-SC-011 | Interview form | P4 | Date, time, mode, location, note | Save | The same fields |
| EMP-SC-012 | Offer form | P4 | Deadline | Send offer | The same field |
| EMP-SC-013 | Placements | P2 | Student, dates, minutes, state | None | Student, state |
| EMP-SC-014 | Placement detail | P3 | Time entries, report, evaluation, completion | None | The tabs and the facts |
| EMP-SC-015 | Time entry decision | P4 | Date, minutes, task, decision, reason | Approve or reject | The same fields |
| EMP-SC-016 | Evaluation form | P4 | Five scores, comment | Submit | The same fields |
| EMP-SC-017 | Completion confirm | P4 | Minutes, evaluation, note | Confirm | The same fields |
| EMP-SC-018 | Company report | P2 | Postings, applications, offers, placements | Export | The rows and the export |

## 4. Layout notes

- The desk holds the review. The phone holds the decision.
- The decision bar sits at the bottom on the phone.
- The posting publish is the primary.
- The application detail holds the student files and the decision bar.
- The waiting page holds the case link only.
- The completion confirm is disabled until the evaluation exists.
