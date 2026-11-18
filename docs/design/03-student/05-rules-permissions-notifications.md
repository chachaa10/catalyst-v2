# Student Rules, Permissions, and Notifications

Role: Student
Last updated: 2026-11-18
Status: Draft

## 1. Rule enforcement

| Rule | Check | Where | On break |
| --- | --- | --- | --- |
| BR-007 | The student signs in with the student ID | Sign-in | "The sign-in details do not match." |
| BR-008 | One email at import | Import | The row fails |
| BR-051 | The student owns the search, the application, and the hour record | Every action | The row is absent |
| BR-052 | Four eligibility facts | Apply | The screen names the failed fact |
| BR-053 | One active application for each posting | Apply | "You already applied to this posting." |
| BR-054 | The offer answer and the deadline | Offer | "The offer expired." |
| BR-055 | No application cap. Acceptance withdraws the rest | Accept | The other applications close |
| BR-056 | The posting shows nine fields | Posting detail | A field is missing |
| BR-057 | One reapply after a withdrawal | Apply | "You used the second try." |
| BR-059 | The time entry holds five fields and no overlap | Time entry | "The entry overlaps another entry." |
| BR-060 | At most 16 hours a day | Time entry | "The day passes 16 hours." |
| BR-061 | The upload window | Report upload | The report shows as late |
| BR-062 | The data request scope | Data request | The request covers the four record groups |
| BR-063 | A program change needs a new record | Program change | "A live placement blocks the change." |
| BR-064 | The import creates no account | Import | The account needs a separate action |
| BR-065 | The generated first password | First sign-in | The student sets a new password |
| BR-066 | One invitation for each selected student | Account batch | The result shows created, mailed, skipped |
| BR-093 | The student ID holds 8 digits | Sign-in | "Enter 8 digits for the student ID." |
| BR-094 | The report is one PDF of at most 10 MB | Report upload | "Choose a PDF file." |
| BR-103 | The student sees both evaluations after both submit | Progress | The summary shows "Pending" |

## 2. Permissions applied

| Screen | View | Create | Edit | Approve | Hidden or disabled |
| --- | --- | --- | --- | --- | --- |
| Home | Own step | - | - | - | - |
| Own record | Own | - | - | - | The edit control is absent |
| Postings | Own program and active term | - | - | - | A closed term hides the list |
| Posting detail | Published posting | - | - | - | The apply button is disabled on a failed fact |
| Apply form | - | Application | - | - | The send is disabled without the consent |
| Applications | Own | - | - | - | Another student is absent |
| Application detail | Own | - | - | Answer the offer | The withdraw is hidden after acceptance |
| Placement detail | Own | - | - | - | The employer decision is read-only |
| Time entry form | Own | Time entry | Pending entry | - | An approved entry is read-only |
| Weekly report upload | Own | Report | - | - | The upload is disabled outside the placement |
| Announcements | Own section course | - | - | - | An expired announcement is hidden |
| Progress | Own | - | - | - | The evaluation summary is hidden until both submit |
| Data request | Own | Request | - | - | - |
| Program change | Own | Request | - | - | The send is disabled on a live placement |

## 3. Notifications received

| Event | When | Template |
| --- | --- | --- |
| Application change | The employer moves the application | N-STU-01 |
| Offer | The employer sends an offer | N-STU-02 |
| Offer reminder | One school day before the deadline | N-STU-03 |
| Time entry decision | The employer decides | N-STU-04 |
| Report decision | The adviser decides | N-STU-05 |
| Completion | The adviser confirms | N-STU-06 |

## 4. Reports and exports

| Report | Filters | Export |
| --- | --- | --- |
| Student progress | The own row only | None in the first release |

The student sees the own row. The export waits (STU-DD-001).

## 5. Audit entries

| Action | Row |
| --- | --- |
| Apply | Actor, role, action, target posting, consent time, outcome |
| Withdraw | Actor, role, action, target application, reason, outcome |
| Offer answer | Actor, role, action, target offer, decision, time, outcome |
| Time entry create or edit | Actor, role, action, target entry, minutes, outcome |
| Weekly report upload | Actor, role, action, target week, revision, late flag, outcome |
| Data request | Actor, role, action, target request, type, outcome |
| Program change request | Actor, role, action, target student, new program, outcome |
| Sensitive read | Actor, role, action, target, time, outcome |
| Denied action | Actor, role, action, target, reason, outcome |

## 6. Data touched

| Data item | Read | Write |
| --- | --- | --- |
| Student | Own | No |
| Posting | Published, own program | No |
| Application | Own | Create, withdraw |
| Interview | Own | No |
| Offer | Own | Answer |
| Placement | Own | No |
| Time entry | Own | Create, edit before the decision |
| Weekly report | Own | Create |
| Evaluation | Own, after both submit | No |
| Completion | Own | No |
| Announcement | Own section course | No |
| File | Own | Upload |
| Data request | Own | Create |
| Report | Own row | No |
