---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Company Representative portal

Use the [cross-role specification](../specification/SYSTEM_OVERVIEW.md) for shared behavior. [Audit D1–D22](../specification/DECISION_REGISTER.md) supersede conflicting interview answers.

Use [shared portal workflows](cross-portal-workflows.md) for handoffs and [the decision register](superseded-requirements.md) for superseded assumptions. The product serves one LCC institution, including small organizations with occasional recruitment. Read the [delivery plan](employer-portal-wbs.md) and [implementation gaps](employer-portal-open-gaps.md) before treating a decision as shipped.

## Identity and authority

Admin manages accounts and school configuration. The Company Auditor verifies organizations, representatives and claims and handles corrective posting takedowns. The Company Representative recruits for the authorized company. OJT Advisers own academic clearance, credits, formal holds and completion. Students control submissions and offer acceptance.

If deactivation leaves a vacancy, cancel upcoming interviews and reminders, notify students and disable recruitment until an eligible successor can reschedule. Preserve applications. Preserve verification, placement records and history. Allow a new claim. One account represents at most one company. A company may have no representative, or one current representative. Preserve the company, its records and original authorship across replacements. The incoming representative supplies a reason and proof of authority. Notify the outgoing representative on submission and both parties on decision. The Auditor alone approves a replacement, revokes old access and activates the successor together. Verify authorization on every read, file grant and write. Never turn contact information, an email match or an external placement into authority.

## Registration and verification

1. Register a personal account using legal name, verified email, password confirmation and terms and privacy acceptance. Allow optional middle name and suffix. Resume a private onboarding draft after verification.
2. Search the school directory first. Show minimal identifying details. Offer registration for a new organization, a claim for an existing company or replacement for a represented one. Keep private records hidden during a claim.
3. Collect registered name, legal structure, industry, description, official email and phone, registered Philippine address and applicable registry and number. Support trade name, logo, website, social links, landline, size, establishment year and registration date as optional fields. Use PSGC region, province where applicable, city or municipality and barangay plus street, unit and postal code. Record distinct branches and actual workplaces. All branches share company verification. Separate legal subsidiaries have their own company.
4. Collect representative name, verified account email, mobile and designation. Department, company email and photo are optional. An authorized representative can also sign workplace forms. Record the responsible supervisor on documents without creating another account.
5. Use a configurable evidence checklist by organization type. For companies use SEC or DTI evidence and applicable local permits. For cooperatives use CDA. For government units use official listings or establishing authority. Check applicable education regulators for schools. Support private, public, nonprofit and other organizations. Require evidence of authority such as a designation or authorization letter. BIR 2303 is conditional. Accept appropriate redaction. Escalate sole proprietorship eligibility for a documented school decision. Registry lookup is optional. See the [evidence matrix](company-verification-policy.md#proposed-checklist-defaults) and [source notes](philippine-host-evidence.md).
6. Obtain an authenticity and authority declaration. Submit one package, with one decision covering the business and representative authority. Reuse valid company approval for a new representative. Show draft, under review, needs revision, approved, rejected or withdrawn. Identify individual corrections and preserve versions. Notify at 30, 14 and 7 days before expiry. Allow 30 calendar days after required verification evidence expires before restricting recruitment for that lapse. Follow the [renewal rules](company-verification-policy.md#restrictions). Timely submissions preserve recruitment during review. After a missed deadline, allow existing applicant review, interviews, renewal and intern management. Block publication, new applications, new offers and pending offer acceptance.
7. Allow preparation of private drafts during review. Require a verified company, an authorized representative for recruitment. Public profile changes may be made directly. Protected identity, authority and business changes retain the last approval pending review. Track MOA validity separately. BSIS attendance requires confirmed notarized coverage. Full initial clearance governs official credit.

## Workspace

Use Catalyst typography, semantic tokens, Hugeicons and shadcn-svelte. Provide a collapsible sidebar, mobile drawer, header search with Ctrl/Cmd K, notifications, account and theme controls. Preserve filters and focus. Use compact tables on desktop and stacked records on narrow screens. Every view needs permission, loading, failure and useful empty states.

| Destination | First decision and primary action |
| --- | --- |
| Overview | Resolve verification or corrections, then prioritize new applicants, interviews, deadlines and expiring evidence. Link counts to filtered lists. Show posting performance and recent activity. |
| Internship postings | Search by title, location and status. Create, duplicate or manage a posting. Detail tabs cover overview, applicants, interviews, offers and activity. |
| Applications | Screen applicants across authorized postings. Show table, board, split detail and dedicated mobile detail. |
| Interviews | Review dated agenda, mode, attendance, changes and upcoming meetings. |
| Offers | Track pending, accepted, declined, expired and withdrawn offers with response deadlines. |
| Interns | Search by name, branch, program, term and placement stage. Open the company checklist and official progress. |
| Calendar | Agenda and month views of interviews, offers, posting deadlines, deployment dates and expiring agreements or documents. |
| Inbox | Open record-specific conversations only. Keep scheduling events with the application. |
| Company profile | Edit public information and branches. Preview the authenticated student directory entry. Hide evidence, personal contacts and internal assessments. |
| Verification | Track evidence, status, corrections, MOA and expiry. |
| Settings | Account, password and notification preferences. |

## Posting contract

Autosave private drafts. Step one collects position, optional department, description, responsibilities, onsite workplaces, immutable target per location, application deadline, optional expected start and allowance classification. Use With allowance, Without allowance or To be discussed. Omit amounts, schedules, benefits fields, company hours and end dates from the posting and student filters. Step two collects qualifications, selected or all school programs, optional shared required and preferred skills, additional school-approved application files and reapplication policy (default on). Program eligibility gates applications. Skill matching never disqualifies. Step three previews the student view and offers draft, publish now or scheduled Philippine time. Recheck eligibility when publishing. Failed verification at scheduled publication returns the posting to Draft with notice. Require manual publication. No routine posting moderation.

All locations share terms. One live application per student per posting selects one location. Freeze locations and targets at first publication. Permit description corrections and deadline extensions with activity history. Snapshot applied terms and exact files. Duplicate into a fresh draft for changed terms or another recruitment cycle. Reset dates, decisions and applicants.

Intake clocks, targets, grace, reopening and closure follow the [recruitment lifecycle](recruitment-lifecycle.md#posting-and-branch-intake). Ordinary closure stops new applications only. Resolve remaining applications individually before archiving. Delete only unpublished independent drafts.

## Applicant to confirmed placement

Use unread separately from Under review. Permit direct shortlisting, interviewing, rejection or offering. Compare up to three candidates for the same posting. Show factual skill matches, shared profile, academic program, year, required hours, branch, application message and submitted files. No rankings, private notes, unsolicited directory, grades, address, journals, cases or other applications. During open intake, allow bulk review, shortlist or rejection with confirmation and persistent per-record results. Provide respectful rejection reasons. Preserve rejected and withdrawn attempts and show a reapplication link. Recheck eligibility on submission.

Interviews are individual events with optional title and instructions, mode-specific contact, link or location, Philippine time and default 30-minute duration. Allow multiple rounds, warn on overlap and retain changes. RSVP is optional and separate from actual attendance. Keep the original appointment pending a reschedule decision. Representative changes require a reason and fresh invitation. Send reminders at 24 hours and one hour. Record completion, absence or cancellation. No automatic penalties.

Prefill each offer, preview before sending and preserve issued terms. Generate a downloadable letter and allow an optional company PDF. Highlight alternative branches and require explicit informed acceptance. Default to seven days. Handle extension requests in messages. Allow deadline extensions before expiry. Withdraw with a reason and reissue for other corrections. One outstanding offer per application. Permit multiple competing offers. Decline reason is optional. Expired or declined offers allow a new offer on the same application.

Before acceptance preview affected counts and require acknowledgment. Atomically confirm one placement, close competing applications, offers, interviews and external requests and preserve reasons. Other companies see only “This student is no longer available for this internship.” No rival identity or details. Acceptance alone never permits attendance.

## Interns and records

Follow the [visibility matrix](permissions-and-visibility.md#company-access-by-stage). Show authorized internal placements. Exclude external placements from all representative features, even after company verification or representative replacement. Show position, branch, official start and semester end reference, adviser, clearance result and credited, required and remaining hours. Do not infer deployment from confirmation. Exclude individual time records, private documents, journals, evaluation scores, school feedback and complaints. Log filtered CSV exports and protect spreadsheet cells.

Supply signed acceptance for internal students. Review school terms first. Route revisions or company templates via the student for Adviser review. Coordinate signatures and notarization. Company personnel can physically sign WARs, letters, DTR and evaluations without portal accounts. The student alone uploads the evaluated BSIS PEF. Issue the physical certificate with period, hours and department directly to the student for in-person school submission. No representative upload. Use [program milestones](notification-matrix.md#bsis-milestone-delivery). Adviser decides credit and completion.

Handle performance remediation outside Catalyst. No direct Adviser messaging or placement exit action.

## Operating details

Use [application disclosure](permissions-and-visibility.md#application-disclosure) for shared fields, [recruitment lifecycle](recruitment-lifecycle.md#offers-and-confirmation) for offer expiry and changed-branch consent, and [notification matrix](notification-matrix.md) for recipients and reminders. Restrict file access again at download. Defer formal complaint handling.

## Screen and interaction detail

The following layout and metric definitions are design recommendations within the approved scope. The [shared workflow guide](cross-portal-workflows.md) distinguishes agreed handoffs from pending decisions.

### Overview and onboarding

| Situation | Primary action | Additional information |
| --- | --- | --- |
| No linked company | Find your company | Resume a saved application. Offer registration only after search. |
| Pending review | View submission | Show the pending request and show draft preparation where allowed. |
| Returned evidence | Correct documents | Show the reason next to each affected file and retain accepted versions. |
| Verified, no postings | Create internship posting | Link the company profile preview and location records. |
| Active recruitment | Review new applications | Show interviews today, approaching offer deadlines and recent decisions. |
| Hosting interns | View interns needing company action | Show clearance state and company evidence due. Keep recruitment visible if active. |
| Restricted | View restriction | Explain affected actions, school contact and continuing placement responsibilities. |
| Failed read | Retry | Never present a failed verification or roster query as an empty company. |

Use one primary next action. Show linked counts, an agenda, active postings by location and recent activity beneath it. A multi-branch posting counts once in the posting summary. Label counts of application attempts separately from unique applicants. Report current valid pending offers separately from confirmed placements and deployed interns. Never substitute confirmation for deployment.

Use existing posting and applicant lists for operational detail. Omit the optional analytics charts.

### Recruitment workspace

- Use a searchable posting list with current status, position, branch summary, application count, target and confirmed counts, effective closing time and actions. Include archived records through a filter. Distinguish scheduled publication from open intake. Preserve search, sorting and filters when returning from a detail.
- The posting detail opens on Overview. Applications, Interviews, Offers and History reuse the same authorized records as their workspace destinations. Scope every count and action to the chosen posting and location. Show old and new values for corrections.
- Let the representative select an applicant from a table or board. Preserve the selected applicant when switching views. Keep Overview, Documents and History beside the list on desktop. On mobile open a full detail page with a return link to the filtered results. Never let moving a card bypass a required reason or offer confirmation.
- For bulk review, preview the eligible count and identify records skipped after a concurrent change. Show persistent individual failures. Never apply a rejection silently to a changed application. Revoke access to files and contact information immediately after rejection or withdrawal. Show only the earlier summary and outcome on reapplication.
- Group interviews by local date. Provide Upcoming, Awaiting confirmation, Past and Cancelled filters. Require the correct meeting place, private video link or authorized phone instructions. Confirmation is optional. Keep actual attendance in history.
- List offers by applicant, posting, location, issue date, response deadline and outcome. Preview consequences before sending or withdrawing. Keep expired terms readable. Extensions use the existing application conversation.

### Company, interns and utilities

- Company profile separates public preview, locations and protected changes. Keep a branch's prior address on historical records. Proposed archival rule: prevent removing a location still needed by active recruitment or placements, then hide retired locations from new drafts.
- Verification shows one decision per application, versioned evidence, applicable MOA, expiry and next action. Explain protected changes using the [verification policy](company-verification-policy.md).
- The roster groups Awaiting deployment, Active and Completed. Distinguish holds and pending completion in detail. Show an individual checklist of company obligations and official progress. Do not show a progress percentage without a valid target.
- Calendar offers agenda and month views. Include interviews, application cutoffs, pending offer deadlines, official placement dates and authorized expiry reminders. Link to the underlying record. Remove obsolete events when appointments move or offers resolve.
- Inbox uses a conversation list and selected thread on desktop. On mobile show each separately. Reuse the student plan's [message limits and delivery behavior](student-portal.md#inbox). Keep the applicant conversation separate from adviser discussions and confidential cases.
- Command search covers only authorized postings, applications and intern records. Recheck every result and recent item. Omit snippets of sensitive evidence. Provide visible navigation for keyboard shortcuts.
- Settings separates personal credentials, protected identity requests and notification preferences. Route password changes through the existing account workflow. The representative cannot approve their own identity or role changes.

### Interaction checks

Keep the highest-priority decision visible before secondary summaries. On narrow screens stack filters, summary facts and record actions. Keep table overflow local. Provide keyboard alternatives to dragging. Return focus after closing a dialog. Preserve draft input and field-level feedback after errors. Distinguish a filtered empty result from no records and denied access. Test changes during review, session expiry, long names, pending requests and duplicate submissions.

