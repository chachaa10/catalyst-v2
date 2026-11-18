# Notification Experience

Scope: shared (Part A12)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the channels as the user meets them.
The record is the truth. The bell points to the record. The email is a short alert. The board is a page.
A role file names the events that touch its records.

## 2. Channels

| Channel | Use | Who sees it | Delay |
| --- | --- | --- | --- |
| Bell | A notice that needs a person | The role that holds the notice | On the next load |
| Email | A notice that needs a person | The role that acts | Within 1 minute |
| Board | An announcement | The students and the employers | When posted |
| Record state | A change on a record | The role that holds the record | On the next load |

The bell points to the record. The record holds the status.
A notice marks read when the user opens it. The count falls by one.

## 3. Email

- The email holds the fact, the next step, and a link to the record.
- It does not copy the record.
- The subject names the fact: "Your offer waits", "Report approved", or "Placement ended".
- The body holds one short paragraph and the link.
- The link opens the record. If the session is gone, the sign-in returns to the record.
- The footer holds the school name and "Do not reply."
- The email is plain text. No image and no tracking pixel.
- The email does not carry a password or a private file.

```text
Hello Juan,

The employer sent an offer for your application. You have 7 days to accept.

[View the offer]

La Concepcion College
```

## 4. The announcement board

- The board is a page with a history.
- An announcement holds a title, a body, a date, an author, and an audience.
- The audience is students, employers, or both.
- The student holds "Notices" in the nav.
- The employer reaches the board from the Home card "Notices".
- The board is read-only for the student and the employer.
- No comments.
- The adviser edits or removes an announcement.
- A removed announcement leaves the board. An undo bar stays 10 s.
- A date filter finds an old announcement.

## 5. The bell and the record state

- The bell sits in the top bar at the right, before the account menu.
- The count badge holds the unread notices. The badge shows "9+" above nine.
- The bell opens a dropdown on the desk and a full page on the phone.
- The panel holds the last 10 notices. Each notice holds the fact, the time, and a link to the record.
- "Mark all read" clears the count.
- A notice marks read when the user opens it. The count falls by one.
- The panel holds an empty state: "No notifications."
- The screen reader says "Notifications, 3 unread."
- The record state stays the truth. The bell points to the record.
- The portal does not push a live update. The count shows on the next load.
- A save checks the record version.
- If the record changed, a banner says "This record changed while you worked. [Reload]". The typed data is kept.
- The user reloads and applies the change again.

## 6. Delivery record

- The admin sees the email status: Queued, Sent, or Failed.
- The admin sees the failed count on the Home.
- The admin holds a retry for a failed notice.
- The other roles do not see the delivery record.
- At the email cap, the queue holds the notice.
- The admin sees the queue and the next send time.
- The notice is not lost.

## 7. Cross-role feedback

| Event | Who acts | Who is told | How |
| --- | --- | --- | --- |
| Offer sent | Employer | Student | Email and application state |
| Offer accepted | Student | Employer | Email and application state |
| Report approved | Adviser | Student | Email and report state |
| Report rejected | Adviser | Student | Email and report state |
| Company suspended | Admin | Employer | Email and company state |
| Placement ended | Admin | Student and employer | Email and placement state |
| Case decided | Auditor | Admin | Email and case state |
| Announcement posted | Adviser | Students and employers | Board |

The email goes to the role that must act.
Every email also shows in the bell of the role that is told.
The record state changes for every role that holds the record.
The board carries an announcement, not a record change.

## 8. Open questions and risks

- Risk: the email cap delays an offer. The queue holds it, and the admin sees the queue.
- Risk: a stale page. The save returns a conflict and the banner keeps the typed data.
- Risk: the employer board. The Home card is the entry point. The nav does not hold it.
- Risk: the bell count on a stale page. The count shows on the next load.
