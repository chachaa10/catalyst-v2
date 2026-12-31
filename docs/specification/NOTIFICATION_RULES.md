---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Notification rules

Use the [event matrix](../plans/notification-matrix.md) for individual events and this contract for shared delivery. Preserve the business change and durable delivery work together. Recheck recipient access before sending. Do not include private files, scores, competing employers or credentials in logs.

| Trigger | Recipient and behavior |
| --- | --- |
| Invitation | Student or staff. Release immediately or later as selected. Issue activation link at dispatch, valid for three days. No temporary password in activation emails. |
| Authentication | Prioritize required OTP and recovery over all bulk traffic. Admin uses authenticator TOTP. |
| Assignment change | Notify affected students and incoming and outgoing Advisers. Former access ends immediately. |
| Representative vacancy | Notify affected participants of cancellations with generic wording. Cancel pending reminders and preserve applications. |
| PEF milestone | Notify the student automatically once. Follow authorized internal representative milestones without sharing scores. No external representative notices. |
| Normal announcement | In-app by default. Optional email subject to preferences. |
| Important announcement | In-app plus required email attempt for Admin and Adviser publications. Routine preferences cannot suppress it. |
| System Health incident | Admin in-app only. One alert per unresolved incident. |

Resolve broadcast recipients at publication, including scheduled broadcasts. Exclude representatives from internal school notices. Mark edits Edited. No acknowledgment or publisher read tracking. Only Adviser announcements offer a private linked question. School-wide Admin broadcasts remain one-way.

## Delivery and recovery

1. Share the Admin-configurable daily bulk limit across batches, default 400. Respect actual provider limits. Reserve available capacity for authentication, then urgent recruitment and academic events, invitations and routine announcements.
2. Keep deferred and quota-paused work queued without consuming invitation validity before dispatch. Retry transient failures with increasing delays and a limit. Pause on quota exhaustion and resume gradually. Surface authentication failures in System Health.
3. Preserve valid links across safe retries. Intentional reissue replaces prior links. Reconcile ambiguous results before retrying. Never repeat accepted jobs on restart or bulk retry.
4. Report held, queued, accepted by provider, retry scheduled, uncertain and needs attention. Provider acceptance cannot prove inbox delivery. Allow address correction and targeted retry. Never re-import students to recover a failed email.
