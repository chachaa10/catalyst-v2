# Matching UI/UX Addendum

Scope: shared (the student, the employer, and the admin)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file adds the matching surfaces to the UI/UX design. The shared patterns in Part A hold.
The matching design sets the score and the rules. This file sets the screens, the fields, the feedback, and the states.

## 2. The student surfaces

### 2.1 The Home section

```text
+--------------------------------------------------+
| Recommended for you              [See all]       |
| +-----------+ +-----------+ +-----------+        |
| | IT Intern | | Data      | | Web       |        |
| | Strong    | | Good      | | Possible  |        |
| | 5 of 7    | | Same city | | Add 2     |        |
| | skills    | |           | | skills    |        |
| +-----------+ +-----------+ +-----------+        |
+--------------------------------------------------+
```

- The section sits under the next step.
- The section holds 3 cards.
- Each card holds the company, the title, the label, one reason, and the deadline.
- The "See all" link opens the Postings with `sort=match`.
- The empty state: "No match yet. Add your skills."
- The loading: 3 card skeletons.
- The error: "The matches did not load." [Retry]
- The cold start: the "Add your skills" prompt.

### 2.2 The Postings list

- The sort control holds "Newest" (default) and "Best match".
- The label sits on each card.
- The "Show all" toggle sits next to the sort.
- The label holds a word and an icon.
- The empty state: "No posting is open for your program."

### 2.3 The Posting detail

```text
+--------------------------------------------------+
| IT Intern · Dela Cruz Trading                    |
| [Strong match] 5 of 7 skills match               |
| Same city · The start date fits your term        |
| Gap: 2 skills to add: SQL, Excel                 |
| [Not for me]                                     |
+--------------------------------------------------+
```

- The panel sits under the title.
- The panel holds the label, 2 strengths, and 1 gap.
- The "Not for me" action opens the reason dialog.
- The dialog holds 5 reasons and a note.
- The success: "The posting is hidden. [Undo]"
- The panel hides when the match is off.

### 2.4 The profile

- The "Skills and preferences" section sits on the own record.
- The skills: up to 10, from the admin list.
- The city: a text field.
- The work mode: onsite, remote, hybrid, or any.
- The save: "Save skills" and "Save preferences".
- The cold start prompt links here.

## 3. The employer surface

- The posting form gets a "Skills" section.
- The section holds up to 10 skills from the admin list.
- The helper: "Pick the skills the intern needs."
- The posting detail shows the skills.
- The application shows the student skills after the apply.

## 4. The admin surfaces

### 4.1 Matching settings

```text
+--------------------------------------------------+
| Matching settings                                |
| Skills  [Add skill]                              |
| [Excel] [SQL] [Python] ...                       |
| Weights  Skills [50] Location [15] Mode [10]     |
|          Date [15] Freshness [10]  Sum 100       |
| Bands    Strong [80] Good [60]                   |
| [x] The match is on                              |
| [Save settings]                                  |
+--------------------------------------------------+
```

- The screen holds the skill list, the weights, the bands, and the switch.
- The weights sum to 100. The sum shows live.
- The save writes an audit row.
- The error: "The weights must sum to 100." "The strong band must be above the good band."

### 4.2 Matching dashboard

```text
+--------------------------------------------------+
| Matching dashboard                               |
| Strong 120 · Good 340 · Possible 210             |
| Views 1,200 · Applies 180 · Dismissals 40        |
| Compute 85 ms · Cache 92%                        |
+--------------------------------------------------+
```

- The dashboard holds the score distribution, the counts, the compute time, and the cache hit rate.
- The period filter: 7 days, 30 days, or the term.

## 5. The action feedback register

| ID | Screen | Action | Trigger and ack | Progress | Success | Failure and fix | Next, undo, SR, others | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| STU-AF-015 | STU-SC-002 | Save skills | Click "Save skills". The button shows a pressed state. | A spinner after 1 s. | "Skills saved. 3 skills added." | "The skills were not saved. `<reason>`. [Retry]" | Next: the own record. Undo: none. SR: "Skills saved." Others: none. | Complete |
| STU-AF-016 | STU-SC-002 | Save preferences | Click "Save preferences". The button shows a pressed state. | A spinner after 1 s. | "Preferences saved." | "The preferences were not saved. `<reason>`. [Retry]" | Next: the own record. Undo: none. SR: "Preferences saved." Others: none. | Complete |
| STU-AF-017 | STU-SC-004 | Dismiss a posting | Click "Not for me". The dialog opens. | A spinner after 1 s. | "The posting is hidden. [Undo]" | "The posting was not hidden. `<reason>`. [Retry]" | Next: the postings. Undo: "Undo". SR: "Posting hidden." Others: the admin counts. | Complete |
| EMP-AF-026 | EMP-SC-007 | Save the posting skills | Click "Save draft" or "Publish". The button shows a pressed state. | A spinner after 1 s. | "Posting saved. 5 skills." | "The posting was not saved. `<field error>`. Fix the field and save again." | Next: the posting. Undo: none. SR: "Posting saved." Others: none. | Complete |
| ADM-AF-051 | ADM-SC-025 | Save the matching settings | Click "Save settings". The button shows a pressed state. | A spinner after 1 s. | "Settings saved. The match uses the new weights." | "The settings were not saved. The weights must sum to 100. [Fix the weights]" | Next: the settings. Undo: none. SR: "Settings saved." Others: the students and the employers see the new score. | Complete |
| ADM-AF-052 | ADM-SC-025 | Add a skill | Click "Add skill". The dialog opens. | A spinner after 1 s. | "Skill added." | "The skill was not added. The name exists. [Use the existing skill]" | Next: the settings. Undo: none. SR: "Skill added." Others: none. | Complete |
| ADM-AF-053 | ADM-SC-025 | Retire a skill | Click "Retire". The dialog opens. | A spinner after 1 s. | "Skill retired. The postings keep the skill." | "The skill was not retired. `<reason>`. [Retry]" | Next: the settings. Undo: none. SR: "Skill retired." Others: none. | Complete |

## 6. The forms and states

### 6.1 The new forms

| ID | Form | Fields | Validation | Error text | Data safety |
| --- | --- | --- | --- | --- | --- |
| STU-FM-007 | Skills and preferences | Skills (up to 10) · City · Work mode | On submit | "Pick a skill from the list." "Enter your city." | Keeps every value. |
| EMP-FM-015 | Posting skills | Skills (up to 10) | On submit | "Pick a skill from the list." | Keeps every value. |
| ADM-FM-018 | Matching settings | Five weights · Two bands · Switch | On submit | "The weights must sum to 100." "The strong band must be above the good band." | Keeps every value. |
| ADM-FM-019 | Skill | Name · Category | On blur and on submit | "The skill name exists." "Enter a category." | Keeps every value. |

### 6.2 The new states

| Screen | Empty | Loading | Error | Success | Offline |
| --- | --- | --- | --- | --- | --- |
| Home section | "No match yet. Add your skills." | 3 card skeletons | "The matches did not load." [Retry] | The cards show | The read stays |
| Postings sort | The base list | The card skeleton | "The postings did not load." [Retry] | The cards show | The read stays |
| Detail panel | The panel hides | The panel skeleton | "The match did not load." [Retry] | The panel shows | The read stays |
| Matching settings | The defaults | The form skeleton | "The settings did not load." [Retry] | "Settings saved." | The write disables |
| Matching dashboard | "No data yet." | The card skeleton | "The dashboard did not load." [Retry] | The cards show | The read stays |

## 7. The accessibility

- The label holds a word and an icon. The label is not color alone.
- The panel is keyboard reachable. The "Not for me" action is a button.
- The sort control is a native select.
- The "Show all" toggle is a switch with a label.
- The dialog holds a focus trap.
- The score is not the only signal. The reasons are text.

## 8. The traceability

- The design: SYS-DD-019, SYS-DD-020, and `docs/design/shared/matching.md`.
- The screens: STU-SC-001, STU-SC-002, STU-SC-003, STU-SC-004, EMP-SC-007, ADM-SC-025, and ADM-SC-026.
- The forms: STU-FM-007, EMP-FM-015, ADM-FM-018, and ADM-FM-019.
- The actions: STU-AF-015 to STU-AF-017, EMP-AF-026, and ADM-AF-051 to ADM-AF-053.
- The rules: the cap of 5 active applications, the "Show all" toggle, and the privacy rule.

## 9. The open items

- The skill list content. The school names the 50 skills.
- The admin screen IDs ADM-SC-025 and ADM-SC-026 are new. The base admin design ends at ADM-SC-024.
- The weights and the bands are a starting point.
