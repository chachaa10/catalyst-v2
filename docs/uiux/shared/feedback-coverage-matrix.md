# Feedback Coverage Matrix

Scope: shared (Part C)
Last updated: 2026-11-18
Status: Draft

## 1. How to read the matrix

Each row names a screen action and the register entry that covers it.
A missing entry is silent.
The count must reach zero before the design is Done.

## 2. Coverage summary

| Role | Actions | Covered | Silent |
| --- | --- | --- | --- |
| Admin | 53 | 53 | 0 |
| OJT Adviser | 14 | 14 | 0 |
| Student | 17 | 17 | 0 |
| Employer | 26 | 26 | 0 |
| Company Auditor | 8 | 8 | 0 |
| **Total** | **118** | **118** | **0** |

## 3. Admin actions

| Screen | Action | Entry |
| --- | --- | --- |
| Home | Resend a failed notice | ADM-AF-001 |
| Terms | Create a term | ADM-AF-002 |
| Term form | Save a term | ADM-AF-003 |
| Term form | Set a term active | ADM-AF-004 |
| Term form | Close a term | ADM-AF-005 |
| Sections | Create a section | ADM-AF-006 |
| Section form | Save a section | ADM-AF-007 |
| Section courses | Create a section course | ADM-AF-008 |
| Section course form | Save a section course | ADM-AF-009 |
| Section course form | Change the adviser | ADM-AF-010 |
| Holidays | Add a holiday | ADM-AF-011 |
| Holidays | Remove a holiday | ADM-AF-012 |
| Students | Filter the students | ADM-AF-013 |
| Students | Select rows | ADM-AF-014 |
| Students | Import students | ADM-AF-015 |
| Students | Create accounts | ADM-AF-016 |
| Student form | Save a student | ADM-AF-017 |
| Import | Upload the CSV | ADM-AF-018 |
| Import | Preview the rows | ADM-AF-019 |
| Import | Save the valid rows | ADM-AF-020 |
| Staff accounts | Invite a staff account | ADM-AF-021 |
| Staff accounts | Deactivate an account | ADM-AF-022 |
| Invitation | Send an invitation | ADM-AF-023 |
| Matrix | Toggle a permission | ADM-AF-024 |
| Matrix | Save the matrix | ADM-AF-025 |
| Company detail | Approve a company | ADM-AF-026 |
| Company detail | Reject a company | ADM-AF-027 |
| Company detail | Suspend a company | ADM-AF-028 |
| Company detail | Reinstate a company | ADM-AF-029 |
| Company detail | Read a company file | ADM-AF-030 |
| Memberships | Approve a membership | ADM-AF-031 |
| Memberships | Reject a membership | ADM-AF-032 |
| Memberships | Revoke a membership | ADM-AF-033 |
| Cases | Assign an auditor | ADM-AF-034 |
| Cases | Reassign an auditor | ADM-AF-035 |
| Cases | Reopen a case | ADM-AF-036 |
| Placements | End a placement | ADM-AF-037 |
| Placements | Move a placement | ADM-AF-038 |
| Placements | Open the evaluation tab | ADM-AF-039 |
| Placements | Open the completion tab | ADM-AF-040 |
| Placements | Reopen an evaluation | ADM-AF-041 |
| Placements | Override the completion | ADM-AF-042 |
| Audit | Filter the audit trail | ADM-AF-043 |
| Reports hub | Export the report | ADM-AF-044 |
| Report detail | Filter the report | ADM-AF-045 |
| Report detail | Sort the report | ADM-AF-046 |
| Report detail | Export the report detail | ADM-AF-047 |
| Archive | Filter the archive | ADM-AF-048 |
| Data requests | Approve a data request | ADM-AF-049 |
| Data requests | Reject a data request | ADM-AF-050 |

## 4. OJT Adviser actions

| Screen | Action | Entry |
| --- | --- | --- |
| Placements | Filter the placements | ADV-AF-001 |
| Queue | Sort the queue | ADV-AF-002 |
| Report detail | Approve a report | ADV-AF-003 |
| Report detail | Reject a report | ADV-AF-004 |
| Report detail | Download the file | ADV-AF-005 |
| Placement detail | Open the evaluation | ADV-AF-006 |
| Evaluation | Save the draft | ADV-AF-007 |
| Evaluation | Submit the evaluation | ADV-AF-008 |
| Completion | Confirm the completion | ADV-AF-009 |
| Announcement form | Post an announcement | ADV-AF-010 |
| Announcement form | Edit an announcement | ADV-AF-011 |
| Announcements | Remove an announcement | ADV-AF-012 |
| Workload | Filter the workload | ADV-AF-013 |
| Workload | Export the workload | ADV-AF-014 |

## 5. Student actions

| Screen | Action | Entry |
| --- | --- | --- |
| Postings | Filter the postings | STU-AF-001 |
| Apply form | Upload the resume | STU-AF-002 |
| Apply form | Upload the cover letter | STU-AF-003 |
| Apply form | Accept the consent | STU-AF-004 |
| Apply form | Submit the application | STU-AF-005 |
| Application detail | Withdraw the application | STU-AF-006 |
| Application detail | Apply again | STU-AF-007 |
| Application detail | Accept the offer | STU-AF-008 |
| Application detail | Decline the offer | STU-AF-009 |
| Time entry | Save the draft | STU-AF-010 |
| Time entry | Submit the time entry | STU-AF-011 |
| Report upload | Upload the weekly report | STU-AF-012 |
| Data request | Send the data request | STU-AF-013 |
| Program change | Send the program change | STU-AF-014 |

## 6. Employer actions

| Screen | Action | Entry |
| --- | --- | --- |
| Company profile | Register a company | EMP-AF-001 |
| Company profile | Edit the company | EMP-AF-002 |
| Membership | Join a company | EMP-AF-003 |
| Documents | Upload a document | EMP-AF-004 |
| Case | Open a case | EMP-AF-005 |
| Case | Submit a case | EMP-AF-006 |
| Posting form | Create a posting | EMP-AF-007 |
| Posting form | Edit a posting | EMP-AF-008 |
| Posting form | Publish a posting | EMP-AF-009 |
| Posting detail | Close a posting | EMP-AF-010 |
| Posting detail | Reopen a posting | EMP-AF-011 |
| Postings | Filter the postings | EMP-AF-012 |
| Application detail | Review an application | EMP-AF-013 |
| Application detail | Reject an application | EMP-AF-014 |
| Applications | Filter the applications | EMP-AF-015 |
| Interview form | Record an interview | EMP-AF-016 |
| Offer form | Send an offer | EMP-AF-017 |
| Offer form | Withdraw an offer | EMP-AF-018 |
| Time entry decision | Approve a time entry | EMP-AF-019 |
| Time entry decision | Reject a time entry | EMP-AF-020 |
| Placement detail | Comment on a report | EMP-AF-021 |
| Evaluation form | Submit an evaluation | EMP-AF-022 |
| Completion confirm | Confirm the completion | EMP-AF-023 |
| Placements | Filter the placements | EMP-AF-024 |
| Company report | Export the company report | EMP-AF-025 |

## 7. Company Auditor actions

| Screen | Action | Entry |
| --- | --- | --- |
| Case queue | Claim a case | AUD-AF-001 |
| Case detail | Open the evidence file | AUD-AF-002 |
| Decision form | Approve the case | AUD-AF-003 |
| Decision form | Reject the case | AUD-AF-004 |
| Conflict declaration | Declare a conflict | AUD-AF-005 |
| Case queue | Filter the case queue | AUD-AF-006 |
| Compliance report | Filter the compliance report | AUD-AF-007 |
| Compliance report | Export the compliance report | AUD-AF-008 |

## 8. Silent actions

No role holds a silent action.
The matching addendum adds 7 actions. See [matching-addendum.md](matching-addendum.md).
