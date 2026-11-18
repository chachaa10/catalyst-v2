# Audit Log Design

Scope: shared (Part A8)
Last updated: 2026-11-18
Status: Draft

## 1. Purpose and scope

The audit answers who changed what, when, and why.
It holds state changes, overrides, denied actions, and sensitive reads.
An ordinary read writes no row.
The trail is append-only. A row is added. No row changes and no row is removed.

## 2. Event list

| Group | Events | Outcome |
| --- | --- | --- |
| Term and setup | Term create, term state, section create, section update, section course adviser change | done |
| Account | Account create, account deactivate, invitation send, password reset | done |
| Permission | Permission update | done |
| Company | Company decide, membership decide, company suspend, company reinstate, verification reopen | done |
| Posting | Posting publish, posting close, posting reopen | done |
| Application | Application review, offer send, offer withdraw | done |
| Placement | Placement start, placement end, placement move | done |
| Hours | Time entry decide, weekly report decide, evaluation submit, evaluation reopen, completion confirm, completion override | done |
| Announcement | Announcement create, announcement update, announcement remove | done |
| File | File upload, file type reject, file delete | done |
| Notice | Notice resend | done |
| Denial | Permission denial, out-of-scope read, state-blocked action, failed sign-in | denied |
| Sensitive read | Student record, resume, cover letter, company document, MOA, evaluation, report export | done |

The notice send and the notice failure sit in the delivery record (DM-033).
The audit holds the resend, not each send.

## 3. Row fields

| Field | Meaning |
| --- | --- |
| id | The internal time-ordered ID |
| actor | The user ID |
| role | The role at the time |
| action | The action key, for example `placement.end` |
| target type | The record type |
| target id | The record ID |
| reason | The user text. Empty for a read |
| outcome | done, denied, or failed |
| at | The time in UTC |
| request id | The request that caused the event |

The row holds no name, no email, no file content, and no IP address.
The screen joins the actor name from the user record.

## 4. Write rules

- One row for each event.
- The row writes in the same transaction as the state change.
- A denied action writes a row after the check.
- A sensitive read writes a row before the data leaves the server.
- A read of the audit writes no row.
- The reason is trimmed to 500 characters.
- The row holds the IDs only. The display joins the names.

## 5. Read and display

- The admin reads the audit for one record.
- The admin filters by actor, action, target type, and date.
- The page is read-only.
- A row shows the actor name, the role, the action, the target link, the reason, the time, and the outcome.
- The auditor does not read the audit.
- The archive holds the old rows. The admin reads the archive.

## 6. Retention and archive

- The trail stays for the term plus one academic year (BR-030).
- Then it moves to the archive state.
- The archive is read-only. No restore.
- A read of the archive writes no row.

## 7. Open questions and risks

- Risk: A bulk report export writes one row, not one row for each record. The row holds the filter.
- Risk: The audit grows with the sensitive reads. The index on the target and the time keeps the query fast.
- Risk: A denial writes a row. A brute-force attack can fill the table. The rate limit reduces it.
- Risk: The reason holds user text. The text can hold personal data. The screen warns the user.
