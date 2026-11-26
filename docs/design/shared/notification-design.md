# Notification Design

Scope: shared (Part A6)
Last updated: 2026-11-18
Status: Earlier design for reference

The notice IDs below belong to an earlier plan. Use the [current role workflows](../../README.md#2-first-release-guidance) for decision owners and hand-offs. Do not send notices for retired actions or review timers.

## 1. How to read a notice

- A notice is one email to one person about one event.
- A notification is the stored row for one notice.
- An announcement is one adviser message to one section course. It shows on the board and goes by email.
- Each notice holds one template key, one recipient, and one related record.
- The template text lives in code. The row holds no body.

## 2. Event list

The list holds 27 events: 22 plan notices, 3 identity notices, 1 announcement email, and 1 employer expiry warning (PCR-002).

| ID | Event | To | When |
| --- | --- | --- | --- |
| N-ADM-01 | Company submission | Admin | At once |
| N-ADM-02 | Membership request | Admin | At once |
| N-ADM-03 | Expiry warning | Admin | 07:00, 30 days before |
| N-ADM-04 | Data request | Admin | At once |
| N-ADV-01 | New weekly report | Adviser of record | At once |
| N-ADV-02 | New revision | Adviser of record | At once |
| N-ADV-03 | Placement change | New adviser | At once |
| N-STU-01 | Application change | Student | At once |
| N-STU-02 | Offer | Student | At once |
| N-STU-03 | Offer reminder | Student | 09:00, one school day before |
| N-STU-04 | Time entry decision | Student | At once |
| N-STU-05 | Report decision | Student | At once |
| N-STU-06 | Completion | Student | At once |
| N-EMP-01 | New application | Employer | At once |
| N-EMP-02 | Offer answer | Employer | At once |
| N-EMP-03 | Time entry submitted | Employer | At once |
| N-EMP-04 | Weekly report submitted | Employer | At once |
| N-EMP-05 | Completion confirmed | Employer | At once |
| N-EMP-06 | Account decision | Employer | At once |
| N-EMP-07 | Expiry warning | Employer | 07:00, 30 days before |
| N-AUD-01 | New assigned case | Auditor | At once |
| N-AUD-02 | Reassigned case | New auditor | At once |
| N-AUD-03 | Expiry warning | Assigned auditor | 07:00, 30 days before |
| N-ID-01 | Staff invitation | The person | At once |
| N-ID-02 | Student invitation | The student | At once |
| N-ID-03 | Password reset | The person | At once |
| N-ANN-01 | Announcement | Each student in the section course | At once |

## 3. Template list

Each subject uses this shape: the portal name, the event, and the record.

| ID | Subject |
| --- | --- |
| N-ADM-01 | New company account: {company} |
| N-ADM-02 | New membership request: {employer} for {company} |
| N-ADM-03 | Expiry warning: {company} {document} ends {date} |
| N-ADM-04 | New data request: {student ID} |
| N-ADV-01 | New weekly report: {student} week {week} |
| N-ADV-02 | New revision: {student} week {week} |
| N-ADV-03 | Placement change: {student} at {company} |
| N-STU-01 | Application update: {posting} |
| N-STU-02 | Offer: {posting} at {company} |
| N-STU-03 | Offer reminder: answer by {date} |
| N-STU-04 | Time entry {decision}: {date} |
| N-STU-05 | Report {decision}: week {week} |
| N-STU-06 | Completion confirmed: {company} |
| N-EMP-01 | New application: {student} for {posting} |
| N-EMP-02 | Offer {answer}: {student} |
| N-EMP-03 | Time entry to review: {student} {date} |
| N-EMP-04 | Weekly report: {student} week {week} |
| N-EMP-05 | Completion confirmed: {student} |
| N-EMP-06 | Account {decision} |
| N-EMP-07 | Expiry warning: {document} ends {date} |
| N-AUD-01 | New case: {company} {program} {term} |
| N-AUD-02 | Reassigned case: {company} |
| N-AUD-03 | Expiry warning: {company} accreditation ends {date} |
| N-ID-01 | Your portal invitation |
| N-ID-02 | Your student portal account |
| N-ID-03 | Reset your portal password |
| N-ANN-01 | {adviser}: {title} |

### 3.1 Body shape

1. Greeting: the person's name.
2. What happened: one sentence.
3. The facts: the record, the date, and the decision.
4. The next step: one sentence.
5. The link: one link to the screen.
6. The footer: the school name, the support contact, and "Do not reply".

The body holds no password, except the student invitation.
The body holds no score, no grade, and no file content.
The student invitation holds the link, the student ID, and the generated password.

## 4. Channel and timing

- The channel is email.
- The sender is `catalyst.jobportal@gmail.com`.
- A state change sends within 1 minute through the outbox job.
- The release runs the outbox drain and the send in one step, the Admin daily job.
- An expiry warning sends at 07:00 school time, 30 days before the end date.
- The offer reminder sends at 09:00 school time, one school day before the deadline.
- A non-school day moves the send to the last school day before.
- The queue sends the identity, offer, and time notices first.
- A large batch sends over more than one day when the Gmail cap is near.

## 5. Delivery record

The row holds the recipient, the template, the status, the sent time, the related record, the tries, and the error.
The status is queued, sent, or failed.
The row holds no read time.
The row stores the template and the variables, not the body text.
The read model renders the subject and the body from them.

A failed notice shows as a count on the admin home.
The admin can resend a failed notice.
A resend creates a new row.

## 6. Failure and retry

- A failed send retries after 1 minute, 5 minutes, and 15 minutes.
- After the third try, the status is failed.
- A bad address is not retried. The status is failed with the reason "bad address".
- The admin corrects the email and resends.
- A resend of a student invitation creates a new password.
- The board keeps an announcement when the email fails.

## 7. Open questions and risks

- Risk: The Gmail daily cap can delay a notice. The queue and the priority order limit the delay.
- Risk: The student invitation email holds a password. A forwarded email exposes it. The password expires in 7 days, and the first sign-in forces a change.
- Risk: A notice link can point to a record that the person can no longer read. The screen shows the denial. The notice is not recalled.
- Risk: The admin resend can send a second notice for one event. The delivery record shows both rows.
