# OJT Adviser Screen Layouts

Role: OJT Adviser
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a layout

The 10 screens use five patterns.
A pattern holds a desk wireframe and a phone wireframe.
The table names each screen, the pattern, the columns or sections, the primary action, and the phone facts.
The shell stays on every screen.

## 2. Layouts

### P1 Home

```text
+--------------------------------------------------+
| Home                                             |
| The queue and the next decision                  |
+--------------------------------------------------+
| +----------------------------------------------+ |
| | 12 reports wait · oldest 6 days              | |
| | Week 12 · Juan Dela Cruz · Revision 2        | |
| | [Review the oldest]                          | |
| +----------------------------------------------+ |
| +---------------------+ +---------------------+  |
| | Pending evaluations | | Placements          |  |
| | 3                   | | 18                  |  |
| +---------------------+ +---------------------+  |
| [Announcements] [Workload report]                |
+--------------------------------------------------+
```

The phone holds the queue card, then one card per row.

### P2 List

```text
+--------------------------------------------------+
| Weekly report queue                              |
| 12 reports · oldest 6 days                       |
+--------------------------------------------------+
| [Search student] [Week v] [Clear all]            |
+--------------------------------------------------+
| Week  Student        Revision  Age               |
| 12    Juan Dela Cruz 2         6 days            |
| 11    Maria Santos   1         13 days           |
+--------------------------------------------------+
| Showing 1-20 of 12              < 1 >            |
+--------------------------------------------------+
```

The phone holds the title, the search, a "Filters" button, the cards, and the pagination.

### P3 Report review

```text
+--------------------------------------------------+
| Queue > Week 12                                  |
| Week 12 · Juan Dela Cruz · Revision 2            |
| [Approve report] [Reject report]                 |
+--------------------------------+-----------------+
| File: week-12.pdf  1.2 MB      | Employer comment|
| [Open] [Download]              | "Good work."    |
|                                | History         |
|                                | Rev 1 rejected  |
+--------------------------------+-----------------+
```

The phone holds the file, the comment, the history, and the decision bar.

### P4 Form

```text
+--------------------------------------------------+
| Evaluation · Juan Dela Cruz                      |
| Five scores                                      |
| 1. Professionalism  (1)(2)(3)(4)(5)              |
| 2. Work quality     (1)(2)(3)(4)(5)              |
| 3. Attendance       (1)(2)(3)(4)(5)              |
| 4. Communication    (1)(2)(3)(4)(5)              |
| 5. Initiative       (1)(2)(3)(4)(5)              |
| Comment [__________________________]             |
| [Save draft] [Submit evaluation]                 |
+--------------------------------------------------+
```

The phone holds one column and a sticky bar.

### P5 Completion

```text
+--------------------------------------------------+
| Completion · Juan Dela Cruz                      |
| Approved 486 h · Course 500 h                    |
| Adviser evaluation: 4.2                          |
| Employer evaluation: 4.5                         |
| Note [__________________________]                |
| [Confirm completion]                             |
+--------------------------------------------------+
```

The phone holds the minutes, the summaries, and the confirm.

## 3. The screens

| ID | Screen | Pattern | Columns or sections | Primary action | Phone facts |
| --- | --- | --- | --- | --- | --- |
| ADV-SC-001 | Home | P1 | Queue card, evaluations, placements | Review the oldest | The queue and the count |
| ADV-SC-002 | Placements | P2 | Student, Company, Dates, Minutes, State | None | Student, company, state |
| ADV-SC-003 | Placement detail | P3 | Record, time entries, reports, evaluation | Open the evaluation | The tabs and the facts |
| ADV-SC-004 | Weekly report queue | P2 | Week, Student, Revision, Age | None | Week, student, age |
| ADV-SC-005 | Weekly report detail | P3 | File, comment, history, decision | Approve or reject | The file, the comment, the decision |
| ADV-SC-006 | Evaluation form | P4 | Five scores, comment | Submit evaluation | The scores and the comment |
| ADV-SC-007 | Completion confirm | P5 | Minutes, summaries, note | Confirm completion | The minutes and the confirm |
| ADV-SC-008 | Announcements | P2 | Title, Section course, End date, State | Create | Title, end date, state |
| ADV-SC-009 | Announcement form | P4 | Title, Body, End date | Save | The same fields |
| ADV-SC-010 | Workload report | P2 | Adviser, Section course, Students, Pending | Export | The rows and the export |

## 4. Layout notes

- The report review holds the file on the left and the comment on the right.
- The decision bar sits at the bottom of the report review.
- The evaluation locks after the submit.
- The completion is disabled until the employer confirms.
- The announcement form holds the audience preview.
