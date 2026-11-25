# Auditor Screen Layouts

Role: Company Auditor
Last updated: 2026-11-18
Status: Earlier design for reference

Use these layouts as visual references only. Use the [current Company Auditor workflows](../../05-auditor/03-workflows-and-status-flows.md) for Review Request scope, decisions, and timing.

## 1. How to read a layout

The 5 screens use four patterns: the queue, the detail, the form, and the report.
The auditor reads the evidence. The decision is the only write.

## 2. Layouts

### P1 Queue

```text
+--------------------------------------------------+
| Case queue                          [Report]     |
| [Search] [State v]                               |
+--------------------------------------------------+
| Company        Program  Term  State   Age        |
| Dela Cruz      IT       2026  New     2 days     |
| [Claim]                                          |
+--------------------------------------------------+
```

### P2 Detail

```text
+--------------------------------------------------+
| Case > Dela Cruz Trading                         |
| Dela Cruz Trading · IT · 2026 · New              |
| [Approve] [Reject] [Declare a conflict]          |
+--------------------------------+-----------------+
| Company facts                  | Evidence        |
| Name, address, industry        | Licence         |
|                                | Registration    |
|                                | MOA             |
+--------------------------------+-----------------+
```

### P3 Decision

```text
+--------------------------------------------------+
| Decision · Dela Cruz Trading                     |
| Decision * ( ) Approve  ( ) Reject               |
| Failed item * [Choose]  (on reject)              |
| Reason * [______]                                |
| [Cancel] [Submit decision]                       |
+--------------------------------------------------+
```

### P4 Conflict

```text
+--------------------------------------------------+
| Conflict · Dela Cruz Trading                     |
| Link * [______]                                  |
| Note [______]                                    |
| [Cancel] [Declare]                               |
+--------------------------------------------------+
```

### P5 Report

```text
+--------------------------------------------------+
| Compliance report                [Export]        |
| [State v] [Expiry v]                             |
| Company     State     Expiry                     |
| Dela Cruz   Approved  31 Dec 2026                |
+--------------------------------------------------+
```

## 3. The screens

| ID | Screen | Pattern | Facts | Primary action | Phone note |
| --- | --- | --- | --- | --- | --- |
| AUD-SC-001 | Case queue | P1 | Company, program, term, state, age | Claim | The cards and the claim |
| AUD-SC-002 | Case detail | P2 | Company, licence, registration, MOA | Read the evidence | The facts and the evidence |
| AUD-SC-003 | Decision form | P3 | Decision, reason, failed item | Approve or reject | The same fields |
| AUD-SC-004 | Conflict declaration | P4 | Link, note | Declare | The same fields |
| AUD-SC-005 | Compliance report | P5 | Case, status, expiry | Export | The rows and the export |

## 4. Layout notes

- The queue holds the assigned cases first.
- The evidence sits beside the company facts.
- The decision is the only write.
- The report holds the expiry.
