# Admin Screen Details

Role: Admin
Last updated: 2026-11-18
Status: Draft

## 1. How to read a screen

- Each row holds the information, the actions, and the four states.
- The Admin reads all records. The matrix still checks each action.
- A read-only part shows no edit control.
- A blocked action shows the reason next to the disabled button.

## 2. Screens

| ID | Information | Actions | Empty | Loading | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| ADM-SC-001 Home | Queue counts, term state, failed notice count, open overrides | Open a queue, resend a failed notice | "No work waits." | Card skeleton | "The counts did not load." Retry | The counts show |
| ADM-SC-002 Terms | Code, name, start, end, state | Create, open | "No term yet. Create a term." | Table skeleton | "The terms did not load." Retry | The term rows show |
| ADM-SC-003 Term form | Term fields, state, state action | Save, set active, close | Blank form | Form skeleton | Field errors stay. The save blocks | Saved. Return to the list |
| ADM-SC-004 Sections | Code, program, term, year level | Create, open | "No section yet. Create a section." | Table skeleton | "The sections did not load." Retry | The section rows show |
| ADM-SC-005 Section form | Section fields | Save | Blank form | Form skeleton | Field errors stay | Saved. Return to the list |
| ADM-SC-006 Section courses | Section, course, adviser | Create, open | "No section course yet." | Table skeleton | "The list did not load." Retry | The rows show |
| ADM-SC-007 Section course form | Section, course, adviser | Save, change adviser | Blank form | Form skeleton | Field errors stay | Saved. The audit row shows |
| ADM-SC-008 Holidays | Term, date, name | Add, remove | "No holiday yet. Add a date." | Table skeleton | "The holidays did not load." Retry | The date shows in the list |
| ADM-SC-009 Students | Student ID, name, program, section, account state, check box | Filter, select rows, import, create accounts, open | "No student yet. Import a class." | Table skeleton | "The students did not load." Retry | The rows show. The selection count shows |
| ADM-SC-010 Student form | Nine fields | Save | Blank form | Form skeleton | Field errors stay | Saved. Return to the list |
| ADM-SC-011 Student import | File, preview, row errors, result | Upload, preview, save | "Choose a CSV file." | Parse spinner | Row errors show. The save blocks | The result shows created, skipped, failed |
| ADM-SC-012 Staff accounts | Name, email, role, state | Invite, open, deactivate | "No staff account yet. Invite one." | Table skeleton | "The accounts did not load." Retry | The rows show |
| ADM-SC-013 Staff invitation | Name, email, role | Send | Blank form | Form skeleton | Field errors stay | The invitation is queued |
| ADM-SC-014 Permission matrix | Resource, action, role cells | Toggle, save | The full matrix | Grid skeleton | "The matrix did not save." Retry | The cells save. The audit row shows |
| ADM-SC-015 Companies | Name, status, accreditation, MOA end | Filter, open | "No company yet." | Table skeleton | "The companies did not load." Retry | The rows show |
| ADM-SC-016 Company detail | Company data, documents, membership, cases | Approve, reject, suspend, reinstate, read a file | "The company is not found." | Panel skeleton | "The company did not load." Retry | The decision shows. The audit row shows |
| ADM-SC-017 Memberships | Employer, company, state, age | Approve, reject, revoke | "No request waits." | Table skeleton | "The requests did not load." Retry | The decision shows |
| ADM-SC-018 Verification cases | Company, program, term, state, auditor, age | Assign, reassign, reopen | "No case waits." | Table skeleton | "The cases did not load." Retry | The assignment shows. The notice is queued |
| ADM-SC-019 Placements | Student, company, adviser, dates, hours, state | End, move, open the evaluation or completion tab | "No placement yet." | Table skeleton | "The placements did not load." Retry | The action shows. The audit row shows |
| ADM-SC-020 Audit trail | Actor, role, action, target, reason, time, outcome | Filter, open the target | "No row for this record." | Table skeleton | "The audit did not load." Retry | The rows show. The page is read-only |
| ADM-SC-021 Reports hub | Report name, row count, last update | Open, export | "No report data yet." | Card skeleton | "The reports did not load." Retry | The report opens |
| ADM-SC-022 Report detail | Columns, filters, rows | Filter, sort, export | "No row for this filter. Clear the filter." | Table skeleton | "The report did not load." Retry | The rows show. The export starts |
| ADM-SC-023 Archive | Type, date, record | Filter, open | "The archive is empty." | Table skeleton | "The archive did not load." Retry | The record opens read-only |
| ADM-SC-024 Data requests | Student, type, state, age | Open, approve, reject | "No request waits." | Table skeleton | "The requests did not load." Retry | The decision shows. The audit row shows |
| ADM-SC-025 Courses | Program, code, name, default hours | Save the hours | "No course yet." | Table skeleton | "The courses did not load." Retry | The hours save. The audit row shows |

The placement detail holds three tabs: the record, the evaluation, and the completion.
The company detail holds three tabs: the account, the documents, and the cases.
The student detail holds the record and the account state.

The Admin reads the company documents and the MOA. The Admin does not decide them.
The Admin reads the evaluation and the completion. The Admin reopens or overrides only with a reason.
