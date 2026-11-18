# Security and Privacy

Scope: shared (Part A11)
Last updated: 2026-11-18
Status: Draft

## 1. Data classes

| Class | Examples | Rule |
| --- | --- | --- |
| Public | The posting title, the company name, the location | A signed-in person reads it with the permission. |
| Internal | The term, the section, the course, the school name | A role with the permission reads it. |
| Sensitive | The student record, the resume, the cover letter, the evaluation, the company evidence, the MOA | A sensitive read writes an audit row. The file link is short. |
| Restricted | The audit trail, the permission matrix | The admin only. |

## 2. Threats and controls

| Threat | Control |
| --- | --- |
| A student reads another student | The record scope, the server check, and the audit |
| An employer reads another company | The active membership scope |
| An auditor reads student data | The absolute block in code |
| A stolen session | The 8-hour idle limit, the 7-day limit, the sign-out, and the deactivation |
| A weak password | The 12-character minimum, the blocklist, and the rate limit |
| A malicious file | The type check, the forced download, and no inline display (PCR-001) |
| A shared signed link | The 5-minute life |
| A spam account | The admin approval and the rate limit |
| A bulk export | The row cap and the audit row |
| A request flood | The rate limit and the provider |
| A wrong permission change | The self-lock guard and the audit |
| A lost admin | The setup command |

## 3. Access control rules

- The server checks the role, the permission, and the record scope on each request.
- The screen is not a security boundary.
- The absolute blocks live in code, not in the matrix.
- A denial returns 403 and writes an audit row.
- The file link is issued after the check.
- The report export follows the same scope.
- The API uses the same use cases and the same checks.

## 4. Privacy duties

- The school follows the Data Privacy Act.
- The school collects the data for the OJT record.
- The student reads the own record.
- The employer reads the applicant data after the apply.
- The auditor reads the company evidence, not the student data.
- The database and the bucket sit in the Singapore region. The school confirmed the region on 2026-11-18.
- The school holds a consent time before it shares student data with an employer.

## 5. Data subject requests

- The student submits the request from the own record.
- The form holds the type (access, correction, deletion) and the details.
- The admin decides within 10 school days.
- The decision holds a reason and the action taken.
- Access: the admin sends an export of the record, the applications, the hours, and the reports.
- Correction: the admin edits the record. The old value stays in the audit.
- Deletion: the academic record stays. The contact data can be removed after the retention. The decision names the reason.
- The request and the decision write audit rows.

## 6. Logging and personal data

- The log line holds the request id, the module, the use case, the actor ID, the role, the outcome, and the duration.
- The log holds no name, no email, no file content, and no reason text.
- The audit holds the reason text. The reason can hold personal data. The screen warns the user.
- The error page holds the request id, not the stack trace.
- The support address receives no record data. The footer says "Do not reply".

## 7. Open questions and risks

- SYS-OQ-111: Which Neon region? Answered: Singapore, the nearest to the Philippines.
- Risk: The consent line at apply is one record. A student who applied before the rule has no consent time. The design adds the field now.
- Risk: The deletion decision conflicts with the retention rule. The admin must explain the limit.
- Risk: The Gmail account holds the mail. A personal Gmail account is not a school record system. The school accepts the risk or moves to a school domain.
- Risk: A support email can receive personal data. The footer warns the user.
