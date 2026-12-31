---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Notification matrix

Record applicable events in-app. Critical representative emails require a delivery attempt. Representatives can configure routine email. Student academic-only settings follow the student plan.

## Recruitment and company events

| Event | Student | Company Representative | Timing or restriction |
| --- | --- | --- | --- |
| Submission | Confirmation, optional email | New application in queue | Private drafts generate nothing |
| Application under review | In-app only | Record explicit action | Opening an application does not change its stage |
| Rejection | Reason in portal, required email | Record decision and bulk results | Email links to the protected result |
| Interview scheduled or changed | Invitation, required email | Confirmation | Send changes to both parties. Request RSVP again. |
| Interview reminder | Upcoming appointment | Upcoming appointment | 24 hours and 1 hour before the current appointment. Skip elapsed lead times. RSVP remains optional. |
| RSVP or change request | Show submission and decision | Response or request requiring action | Keep the original time until replacement is approved |
| Interview cancelled | Notify student | Notify representative | Automatically cancel upcoming meetings, reschedule requests and reminders after withdrawal, rejection or competing closure. Keep competing outcomes generic. |
| Scheduled publication fails verification | No public listing | Notify representative of return to Draft and manual publication requirement | Never auto-publish on later approval. |
| Offer issued or approaching expiry | Required email and offer link | Show current response deadline | Student reminders at 24 hours and 2 hours before expiry |
| Extension, withdrawal, decline or expiry | Current outcome and deadline | Current outcome and deadline | Extension requests use messages. Recalculate reminders only after approval. |
| Placement confirmation | Required email and placement link | Confirmed intern at accepted location | Other companies see only “This student is no longer available for this internship.” |
| Intake grace | Show the real application window | Notify at trigger, two days remaining and automatic closure | Track target and deadline independently. Cancel obsolete events after override or extension. |
| Manual reopening | Reflect current availability | Confirm affected location and deadline | Do not revive closed applications |
| Verification or evidence correction | Only relevant external request updates | Decision, affected file and next action | Keep authority evidence private. Notify Auditor of review work. |
| Representative replacement | No student notice | Notify the outgoing representative on submission and both parties on decision | Keep authority evidence private. Approval transfers access atomically. |
| Required document expiry | No company evidence in student notices | Remind at 30, 14 and 7 days | Explain the 30-calendar-day renewal period after expiry. Recompute on approved renewal. Distinguish evidence expiry from MOA expiry. |
| Posting takedown | Give generic notice only. Omit categories and reasons. Notify participants of cancelled interviews. | Reason and authorized next step | No placement review task |
| Authorized message | Configurable email | Configurable email | No message text, attachment or confidential metadata in email |

## Auditor delivery

Send an in-app notice for every event below. Mandatory email applies to the operational events in the first row. Honor individual preferences for the other rows.

| Events | Email | Timing |
| --- | --- | --- |
| Assigned review, resubmission, inactivity reminder, automatic release | Mandatory | Immediate for assigned or urgent work |
| New verification request, representative replacement request, contextual message | Optional | On receipt |
| Routine document expiration summary | Optional | Daily digest |

## Staff and representative continuity

- Notify Admin of released assignments after Auditor deactivation. Cancel stale reminders to the former owner. Route later resubmissions through the shared queue. A blocked last-Auditor deactivation changes no assignments.
- Cancel upcoming interviews and reminders when a representative vacancy disables recruitment. Notify participants and preserve applications. Explain available actions without disclosing account details. Preserve external placement confidentiality. Recheck recipients before delivery.

## Auditor reminders

Remind the assigned Auditor after four calendar days of inactivity. Notify on release after five days. Suppress both while awaiting revision. Cancel obsolete reminders and start a fresh window on resubmission.

## Academic handoffs

On Adviser replacement notify incoming and outgoing Advisers and affected students. Do not expose student records through notices to a former Adviser.

- For the student, attempt email for external registration decisions, requested document corrections, deployment clearance, returned weekly reports, official hours target reached, completion, account correction decisions, important announcements. Document approval, weekly report approval and routine announcement email are optional.
- Remind students about initial or additional requirements at three days and one day, weekly reports one day before an assigned deadline only and final requirements at seven days and one day.
- For BSIS notify the authorized internal representative at the configured 430-credit preparation milestone and at 486 official hours. Do not request PEF uploads. Exclude external placements, evaluations and scores.
- Keep external placement updates between the student and authorized school staff. Exclude representatives from all external placement alerts.

## Delivery

Follow the shared [delivery contract](../specification/NOTIFICATION_RULES.md#delivery-and-recovery). Use Philippine time. Notifications never expose scores, evidence, complaint details, rival identity or sensitive feedback.

The representative's routine email follows preferences. LCC must confirm mandatory representative delivery categories. Preserve student notification history for the approved default of 90 days independent of business record retention.

## BSIS milestone delivery

| Trigger | Audience and action |
|---|---|
| Confirmed notarized coverage, then initial clearance | Tell the student separately when recording opens and when eligible time can count. |
| Submitted revisions, letters, WAR batches, PEF scans and final evidence | Route to the assigned Adviser. Preserve individual record links within batches. |
| Corrections, rest conflicts, overtime decisions or verified work | Show the affected student the relevant record and next action. Distinguish withheld credit. |
| 430 rendered, then 430 official | Invite checking if needed. Automatically unlock and notify the student once at the official milestone, independent of announcements. |
| Adviser marks signed, requests correction or records evaluation | Tell the student the next step without including the score. |
| 486 official, then explicit completion | Separate remaining requirements from confirmed completion. |

Deduplicate repeated processing. Announce consultation times and checking windows to all assigned students, sections, individuals or predefined progress groups. Never expose recipient lists to other students.

## Adviser delivery

Group routine submissions by activity with counts and links to authorized records. Adviser email preferences are configurable with important events on by default. Resolve scheduled announcement recipients at publication, respecting current assignments. Show Edited on changes. Do not require acknowledgment or send acknowledgment reminders. Report exports are manual only.

## Activation email delivery

First-login OTP and activation follow the [shared delivery contract](../specification/NOTIFICATION_RULES.md). Activation links start their three-day validity at dispatch. Sender limits and retries follow the delivery contract. See [Admin Q37.1–5](admin-portal.md#email-delivery-safeguards).

## Admin announcements and alerts

Resolve internal student and staff audiences at publication. Exclude Company Representatives. Normal Admin and Adviser broadcasts default to in-app with optional email. Important broadcasts require an email attempt. Only Adviser announcements support linked questions. Admin System Health alerts are in-app only, once per unresolved issue. See [Admin Round 7](admin-portal.md#round-7-decisions).
