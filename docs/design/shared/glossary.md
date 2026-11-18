# Design Glossary

Scope: shared (all parts)
Last updated: 2026-11-18
Status: Draft

## 1. How to read this glossary

- A term enters this file after the design settles it.
- A term holds one meaning. A second meaning needs a different term.
- The glossary holds no rule and no workflow.
- The planning glossary stays the source for the planning terms.

## 2. Terms

**Adviser of record** The adviser on the placement at the start. A later section course change does not move the placement.

**Announcement** One adviser message to one section course. It shows on the board and goes by email.

**Archive** The read-only state after the retention period. The row stays in its table.

**Case state closed_unapproved** The term ended before the auditor decided the case.

**Notice** One email to one person about one event.

**Notification** The stored row for one notice.

**Outbox event** A side effect that waits for the background job.

**Partial unique key** A uniqueness rule on a subset of rows. Example: one active student record for each student ID.

**Placement snapshot** The facts that the placement copies at the start.

**Public page** A page that opens without a session.

**Record scope** The set of rows that a role can reach for one action.

## 3. Terms to keep apart

- A notice is one email. A notification is the stored row. An announcement is one adviser message to a section course.
- A student ID is a person key. A section code is a class key.
- A company account is the employer record. A MOA is the agreement file.
- A case is the review. An accreditation is the valid period after approval.

## 4. Retired terms

None.
