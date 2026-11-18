# Admin Open Questions

Role: Admin
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read a question

- Each question holds the topic, the detail, the owner, and the effect of a late answer.
- A question moves to section 4 when the school answers it.
- A risk in section 5 names the chance and the effect.

## 2. Question index

| ID | Topic | Status |
| --- | --- | --- |
| [ADM-OQ-001](#adm-oq-001-invited-admin-first-credential) | Invited admin first credential | Answered |
| [ADM-OQ-002](#adm-oq-002-two-school-day-clock) | Two school day clock | Answered |
| [ADM-OQ-003](#adm-oq-003-reason-before-a-sensitive-record-opens) | Reason before a sensitive record opens | Answered |
| [ADM-OQ-004](#adm-oq-004-re-import-with-a-live-placement) | Re-import with a live placement | Answered |
| [ADM-OQ-005](#adm-oq-005-one-active-term) | One active term | Answered |
| [ADM-OQ-006](#adm-oq-006-read-access-after-a-company-switch) | Read access after a company switch | Answered |
| [ADM-OQ-007](#adm-oq-007-the-override-list) | The override list | Answered |
| [ADM-OQ-008](#adm-oq-008-a-duplicate-company-account) | A duplicate company account | Answered |
| [ADM-OQ-009](#adm-oq-009-company-suspension-and-reinstatement) | Company suspension and reinstatement | Answered |
| [ADM-OQ-010](#adm-oq-010-a-suspension-with-an-open-offer) | A suspension with an open offer | Answered |
| [ADM-OQ-011](#adm-oq-011-the-student-id-format) | The student ID format | Answered |
| [ADM-OQ-012](#adm-oq-012-the-audit-event-list) | The audit event list | Answered |
| [ADM-OQ-013](#adm-oq-013-staged-student-account-creation) | Staged student account creation | Answered |

## 3. Open questions

None.

## 4. Answered questions

### ADM-OQ-003 Reason before a sensitive record opens

Answer: A read needs no reason. The audit row records the actor, the target, and the time.

Decision: [ADM-D-028](./decision-log-d-records-and-schedules.md#adm-d-028-the-sensitive-read)

Date: 2026-11-18

### ADM-OQ-004 Re-import with a live placement

Answer: The import refuses the row while the student holds a live placement. The admin moves or ends the placement first.

Decision: [ADM-D-029](./decision-log-d-records-and-schedules.md#adm-d-029-the-re-import-with-a-live-placement)

Date: 2026-11-18

### ADM-OQ-010 A suspension with an open offer

Answer: The suspension cancels an open offer and an open application. The student sees the reason.

Decision: [ADM-D-030](./decision-log-d-records-and-schedules.md#adm-d-030-the-suspension-with-an-open-offer)

Date: 2026-11-18

### ADM-OQ-011 The student ID format

Answer: The student ID holds eight digits and no letters. The value stays unique. The student ID is the sign-in name.

Decision: [ADM-D-026](./decision-log-d-records-and-schedules.md#adm-d-026-the-student-id-format)

Date: 2026-11-18

### ADM-OQ-006 Read access after a company switch

Answer: The switch waits while a live placement exists. The employer finishes the placement first, or the admin ends it with a reason.

Decision: [EMP-D-009](../04-employer/decision-log-b-applications-and-placement.md#emp-d-009-the-membership-switch)

Date: 2026-11-18

### ADM-OQ-001 Invited admin first credential

Answer: The admin sends an email invitation with a one-time link. The link expires in 48 hours. The person sets a password and accepts the role.

Decision: [ADM-D-012](./decision-log-b-academics-and-accounts.md#adm-d-012-staff-account-path)

Date: 2026-11-18

### ADM-OQ-002 Two school day clock

Answer: The clock counts school days only. It pauses on weekends, holidays, and term breaks. The school publishes the calendar.

Decision: [ADM-D-024](./decision-log-c-companies-and-records.md#adm-d-024-two-school-day-clock)

Date: 2026-11-18

### ADM-OQ-005 One active term

Answer: The school holds one active term. The admin closes the current term before another term becomes active.

Decision: [ADM-D-013](./decision-log-b-academics-and-accounts.md#adm-d-013-one-active-term)

Date: 2026-11-18

### ADM-OQ-007 The override list

Answer: The admin holds six overrides: completion, evaluation reopen, placement end, verification reopen, company suspension, and account deactivation.

Decision: [ADM-D-019](./decision-log-c-companies-and-records.md#adm-d-019-override-list)

Date: 2026-11-18

### ADM-OQ-008 A duplicate company account

Answer: The system blocks a new company account with the same name and address as an existing company. The employer joins the existing company.

Decision: [ADM-D-018](./decision-log-c-companies-and-records.md#adm-d-018-duplicate-company)

Date: 2026-11-18

### ADM-OQ-009 Company suspension and reinstatement

Answer: A suspension stops a new posting, a new application, and a new offer. Live placements continue. The admin gives a reason and can reinstate the company.

Decision: [ADM-D-017](./decision-log-c-companies-and-records.md#adm-d-017-company-suspension)

Date: 2026-11-18

### ADM-OQ-012 The audit event list

Answer: The audit trail holds one row for each state change and each override. The row holds the actor, the role, the action, the target, the reason, the time, and the outcome. The rows stay for the term plus one academic year.

Decision: [ADM-D-023](./decision-log-c-companies-and-records.md#adm-d-023-audit-list-and-retention)

Date: 2026-11-18

### ADM-OQ-013 Staged student account creation

Answer: The import creates the student record and the enrollment, with no account. The admin selects rows and creates the accounts in one action. The action sends one invitation email for each student.

Decision: [ADM-D-025](./decision-log-d-records-and-schedules.md#adm-d-025-staged-student-accounts)

Date: 2026-11-18

## 5. Risks for this role

Risk: The school holds two admins. A lost account can block every decision until the setup command runs.

Risk: The admin role carries the widest access. A wrong permission change has a wide effect.

Risk: The admin can override a completion. A weak guard lets an incomplete record pass.
