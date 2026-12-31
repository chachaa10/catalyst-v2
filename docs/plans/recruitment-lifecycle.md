---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Recruitment lifecycle

Both portals use these rules for internal recruitment. The [handoff guide](cross-portal-workflows.md) covers external confirmation, deployment and completion. [School policy items](cross-portal-workflows.md#school-policy-follow-up) identify proposals that still need confirmation.

## Posting and branch intake

A posting describes one position with shared terms and one or more onsite locations. Each location has a positive target. One application selects one accepting location. Changing the selected location cannot create a second ongoing application.

| Event | What changes | What remains valid |
| --- | --- | --- |
| Save draft or schedule publication | Private until successful publication. Recheck company, representative, restrictions and date at publication. Failed verification returns the posting to Draft with notice. Require manual publication after eligibility returns. | Editable locations and targets before first publication |
| Publish | Allow discovery and applications at open branches. No routine posting approval. | Original terms, immutable locations and targets |
| Correct description or extend deadline | Record author, time and changed values. Recalculate the deadline cutoff. | Prior applications retain the exact terms and files they used |
| Change other material terms | Duplicate into a fresh private draft. Reset dates, publication settings and recruitment history. | Original posting and its records |
| Close manually | Require a reason. Stop intake immediately at the selected location or all locations. | Existing applications, interviews and offers continue |
| Close automatically | Stop intake at the earliest active cutoff. Hide the posting from discovery when no branch accepts applications. | Existing applicants may still be reviewed and offered internships |
| Reopen | Check authorization, restrictions and a valid deadline. Extend a past deadline. Explicitly override a reached target when needed. | Prior decisions, applications and counts |
| Archive | After intake closes, resolve every remaining applicant individually before archival. No automatic rejection or separate conclusion action. Keep authorized history. | Placement records and audit history |
| Delete | Allow only unpublished drafts without dependent records. Cancel scheduled publication first. | Published records cannot be deleted |

| Restriction | Existing applicants and interviews | Offers and recovery |
| --- | --- | --- |
| Representative vacancy | Disable recruitment, cancel upcoming interviews and reminders, and notify participants. Preserve applications for rescheduling by the eligible successor. | Block new offers and acceptance until an approved successor is eligible. |
| Evidence lapse | Continue review and existing interviews | Block new offers and acceptance until eligibility returns |
| Posting takedown | Read-only review for this posting. Cancel upcoming interviews and notify participants. | Block issuance and acceptance. Require correction and Auditor review before republication. |


These restrictions preserve confirmed placements. See [Round 5](company-auditor-portal.md#round-5-decisions).

There is no pause state. A takedown is a separate restriction. See [verification policy](company-verification-policy.md#restrictions).

## Two independent clocks

Use Philippine time. Apply these checks to discovery, saved results, deep links, reapplication, final submission and scheduled jobs. Recheck the effective cutoff during submission even if closure processing is late.

1. Count confirmed internal placements by accepted location through completion. An outstanding offer reserves nothing. Exclude external placements.
2. Warn the representative before sending an offer when confirmations plus outstanding offers plus the proposed offer exceed the target. Keep the action available. Neither a reached target nor closure invalidates a valid offer.
3. When a branch first reaches its target, allow intake through the end of the seventh calendar day following that date in Philippine time. Additional confirmations above target do not restart it. **Keep open** suppresses this trigger for the cycle.
4. Start a second seven-calendar-day window after the shared deadline day ends. Continue accepting applications during grace. An extension changes only the deadline clock. A March 31 deadline allows submission through April 7, with cutoff at midnight starting April 8, unless another cutoff applies first.
5. Show the earliest applicable closing time per branch, including the original deadline when it has passed. Manual closure takes effect immediately. Reopening is an explicit action. Dismissing one countdown cannot dismiss the other.

**Example.** A branch reaches target on March 10 and the shared deadline is March 12. Even if the branch reaches target at 2 PM on March 10, intake remains open through March 17 and closes at midnight starting March 18. Selecting Keep open before then allows applications through March 19. An unaffected branch also accepts through March 19.

## Application and interview

| Event | Student view | Representative action |
| --- | --- | --- |
| Private draft | Autosave message and document selections. Resume or discard explicitly. | No access |
| Submit | Preview recipient, branch, shared fields, files and optional message up to 1,000 characters. Acknowledge sharing. | New submission. Opening a record only changes read state. |
| Start review or shortlist | Show the explicit decision on the timeline. | Either stage can be skipped. Allow direct interview, offer or reasoned rejection. |
| Schedule interview | Show time, mode, instructions and optional RSVP alongside current application status. | Individual rounds only. Default duration is 30 minutes. Warn about overlaps without exposing unrelated events. |
| Request another time | Give a reason and optional alternative. Original appointment remains until approved. | Approve, propose another time or decline with reason. Record changes, notify and request RSVP again. |
| Record attendance | Can attend without replying. No automatic penalty. | Record completed, absent or cancelled. Decide the next action independently. |
| Reject or withdraw application | Show respectful rejection reason or record voluntary withdrawal with optional explanation. Withdraw any pending offer on student withdrawal. | Preserve history. Link to prior summaries and outcomes only. Reapplication does not restore prior file access. |
| Reapply | New attempt after rejection or voluntary withdrawal if enabled, currently eligible and intake open. | Preserve earlier decisions and submitted versions. Default reapplication to enabled. |

On withdrawal, rejection or competing application closure, cancel future interviews, open reschedule requests and reminders automatically. Notify both parties and preserve past attendance. Ordinary posting closure alone does not cancel interviews.

## Offers and confirmation

- Allow one pending offer per application and multiple offers across applications. Students can compare up to three. An interview is optional. Preview issued terms, allowance classification, expected start if given and response deadline. Preserve a generated letter and any optional company PDF.
- A different location must belong to the same posting. Show both locations and require explicit consent. Keep the original application unchanged. Use the accepted location for the placement and target count.
- Default to seven days. Display the exact response deadline. At that instant the offer expires even if the job has not run. No posting grace applies. An eligible representative may reissue an expired offer. An extension request in the conversation leaves the deadline unchanged until granted before expiry.
- Representatives can withdraw before acceptance with a reason. Correct material terms by withdrawal and reissue. Students may decline without a reason. Decline or expiry permits a subsequent offer on the same application. Preserve each outcome.
- Preview affected applications, interviews, offers and external requests. Require explicit acknowledgment. Recheck eligibility, authorization, restrictions, current offer and the single ongoing placement rule. Acknowledge changed location separately.
- Confirm one placement and close competing paths together. Cancel competing upcoming interviews and reminders. Keep authorized history. Other companies see only “This student is no longer available for this internship.” Do not disclose the winning path or company. Follow the same privacy rule when an external placement wins.
- Acceptance starts the school clearance process. Subsequent changes use placement requests. A second response or simultaneous external confirmation cannot create a second placement.

## Acceptance cases

| Case | Expected outcome |
| --- | --- |
| Five target slots, ten valid offers to different eligible students | Warn before exceeding target. All ten may accept. Show ten confirmed against five. |
| One branch manually closed, another in grace | Only the accepting branch is selectable. A stale submission must be rechecked. |
| Confirmed placement during grace | Keep its count. No post-confirmation withdrawal. |
| Posting closes before an outstanding offer expires | Allow the otherwise valid offer through its response window. |
| Student confirms an external request at the same instant as accepting an offer | Commit one placement, preserve the losing records and send no contradictory confirmations. |
| Invitation unanswered, student attends | Record completed. Never infer absence from an unanswered invitation. |

## BSIS handoff

Accept general or named endorsement as applicable. Offer acceptance confirms the placement. A signed Acceptance Form supplies separate evidence. Follow [academic handoffs](cross-portal-workflows.md) for notarized MOA coverage, attendance, Week 1 verification and credit. Interview attendance never generates OJT hours.
