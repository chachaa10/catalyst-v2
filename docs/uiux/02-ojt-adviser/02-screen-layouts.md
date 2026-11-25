# OJT Adviser Screen Layouts

Role: OJT Adviser

Status: First-release design summary

Use the [adviser workflows](../../02-ojt-adviser/03-workflows-and-status-flows.md) for the review rules. Use the [WAR design](../shared/war-workflow.md) for the weekly report review layout. These sketches do not set route names or confirm a shipped screen.

## 1. How to read a layout

Show the file and the next decision together on a wide screen. On a phone, show the record, download, history, and decision in that order.

## 2. Layouts

### P1 Home

```text
+-----------------------------------------------+
| OJT Adviser                                   |
| Initial folders           3 to check          |
| Signed WARs                8 to check          |
| Narrative Reports          2 to check          |
| [Open review queue]                            |
| [Templates] [Announcements]                   |
+-----------------------------------------------+
```

Show the date an item arrived. Do not show a deadline or late flag for adviser review.

### P2 List

Show the student, what needs review, and the date it arrived. For a WAR, show the reporting week and revision. Keep initial folders, WARs, and final reports easy to tell apart.

### P3 Report review

```text
+-----------------------------------------------+
| Signed WAR · Week 12 · Revision 2             |
| [Download signed PDF]                          |
| History: Revision 1 returned                   |
| Hours on signed WAR   [ Hours ] [ Minutes ]    |
| [Record hours]    [Return for correction]      |
+-----------------------------------------------+
```

Only the signed file and its review history appear here. The student's journal and draft stay private. If the signed total is wrong, return the WAR with a reason. Do not record a different total.

### P4 Form

Use a single column for templates, announcements, and the program hours target. On the target form, name the program and show the current and proposed values before save. Explain that the change affects students who did not complete OJT.

### P5 Completion

```text
+-----------------------------------------------+
| Narrative Report review                        |
| Recorded hours: 430 h · BSIS target: 430 h    |
| [Download Narrative Report]                    |
| [Accept report]    [Return for correction]     |
+-----------------------------------------------+
```

If the hours target is unknown or unmet, explain why the adviser cannot accept the report. The school uses one signed PEF. There is no separate adviser evaluation screen.

## 3. The screens

| Screen | Pattern | Main action |
| --- | --- | --- |
| Home and review queues | P1, P2 | Open a record that needs a decision |
| Placement and initial folder | P3 | Clear the student to start or return the full folder |
| Weekly report detail | P3 | Record hours from the signed WAR or return it with a reason |
| Narrative Report review | P5 | Accept the finished report or return it with a reason |
| Orientation and templates | P4 | Share the school forms and instructions |
| Announcements | P2, P4 | Share an hours check or other instructions with assigned students |
| Program hours target | P4 | Change the school-approved target for an assigned program |

## 4. Layout notes

- Use download actions for submitted files. Do not display uploads inline.
- Put the reason field in the return action. Show the saved reason in the student’s view.
- Show the announcement audience before the adviser posts it.
