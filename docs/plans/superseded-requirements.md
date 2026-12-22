# Superseded requirements register

For intended behavior, use the [active glossary](../../GLOSSARY.md), [shared rules](cross-portal-workflows.md) and role plans. For actual behavior, check source code and the role gap trackers. Frozen requirements remain historical evidence. A proposal or school sign-off item is never an approved rule.

Source keys refer to the frozen [functional requirements](../requirements/Catalyst-Functional-Requirements-v6.md), [glossary](../requirements/GLOSSARY.md) and [schema audit](../requirements/schema-audit.md). Unqualified question numbers refer to the Company Representative decisions. Auditor numbers refer to the [Auditor plan](company-auditor-portal.md).

| Earlier assumption or conflict | Current direction | Decision source |
| --- | --- | --- |
| Mandatory representative registration for a new external host | The student registers company details in the external proposal. Business verification can proceed without a representative account. | Auditor Q83 A clarifies Q78 C |
| A first-release student complaints module | Defer the student complaint workflow and its reports. | Auditor Q6 |
| Auditor business document downloads and MOA decisions | Preview only. The adviser owns MOA decisions. Scoped CSV reports remain available. | Auditor Q7, Q92 |
| Applicant records visible through company membership alone | A later claim never exposes external placements. Auditor directory views use aggregate student metrics. | D6 E and Auditor Q37 |
| Deactivate the sole active Auditor with a warning | Activate another Auditor first. Requeue work after successful deactivation. | Auditor Q89–90 |
| Retroactive or individual hours changes | Lock program hours before semester start and retain them through completion. | Adviser Q29–31 supersede Q12 and Q18–19 |
| Company end date or extension to continue across semesters | Use semester end as an academic reference only. | Adviser Q32 |
| Adviser rejection for duties outside the degree program | Respect student choice. Check host verification and placement evidence. | Adviser Q37–39 |
| Initial folder limited to acceptance, MOA and SCR | Include acceptance, signed notarized MOA and SCR, one combined ID file and COM. | Adviser Q41–44 and Q56–57 |
| Historical Employer and Company Manager names | Company Representative and Company Auditor retain separate responsibilities. Keep all five roles. | Q8–10 and active glossary |
| Old role keys and links | Plan employer → company_representative and company_manager → auditor. Plan /employer → /company-representative, /sign-up/employer → /sign-up/company-representative and /company-manager → /auditor. Preserve existing records and old inbound links. | Q9 and representative work item 1 |
| Contact implies authorization or multiple active representatives | Contact only, with one active representative per company and one company per representative. No separate supervisor account. | Q10–21 |
| Separate repeated verification submissions | Submit one package. Make one combined registration decision. Reuse a verified company's valid evidence. | Representative Q22–24 and Auditor Q24 |
| Functional requirements 191–192, 342–343, 461 and 523 require routine moderation | Publish directly after company and representative approval. Auditor may take down a posting with reason. Only corrections and deadline extensions after publication. | Q66–78, Q96–98 |
| Structured schedules, benefits, amounts, payment periods and company-defined hours on postings | Onsite, allowance classification and school hours only. External placement schedules and official attendance rules remain separate. | Q69–72 |
| Single posting location | One or more branches, fixed target per branch. One ongoing application per posting. Highlight and obtain consent to a changed offer location. | Q73–76, Q145 |
| Functional requirements 525–528, 533 and schema audit 276–277 enforce capacity | Count confirmations against targets. No reservations or offer cap. Honor valid offers above target. Keep the single ongoing placement rule per student. | Q83–85 revised by Q93–102 |
| Immediate closure, hard deadline, pause or rejection when full | Seven-day grace after either trigger. Allow applications during grace. Permit manual closure, override and reopening. No pause. | Q81–82, Q101–108 |
| Private notes, ratings, mandatory review or interview | Optional stages, separate read state, factual comparison and reasoned rejection. No private notes or ratings. | Q109–123 |
| RSVP required for attendance | RSVP optional. Record actual attendance independently. No automatic rejection. | Q124–138 |
| Separate extension request screen or disclosure of competing outcome | Use application messaging. Show only generic unavailability to competing companies. | Q143, Q151 |
| Adviser-authorized sharing of external placements with representatives | Keep external placements outside the representative portal permanently. | D6 E supersedes Q157 |
| Previous transfer workflow | No transfer or exit after confirmation. | Adviser Round 7 |

Historical legal templates and accepted policies remain versioned. Before rollout review current user-facing policy copy against the role names, permitted purposes, evidence sharing and school approvals. This register does not revise accepted terms or approve an architecture change.

## BSIS IS 181 amendments

Use the [decision record](bsis-ojt-gap-review.md) and [credit rules](bsis-ojt-cross-role-draft.md#credit-and-eligibility) for this cohort. Preserve original requirements and earlier prototype fixtures as history. BSIS D numbers are independent of the earlier recruitment interview.

| Earlier assumption | Replacement |
|---|---|
| Supervisor setup, school terms only, universal uploads | Paper signatories, Adviser-reviewed alternatives, linked coverage and configurable modes |
| Clearance and start required before recording | Confirmed notarized MOA opens recording and WARs. Verified Week 1 establishes start. Complete initial checks release credit. |
| Monday start, mandatory weekly submission, pending overtime holds all credit | Sunday start, accumulated submissions, covered letter and independent regular credit |
| 90% reminder, PEF at full target, multiple channels and hidden student result | 430 official unlock, paper evaluation, student scan and own score visibility |
| Unlimited credit and generic digital compilation | 486 target, 500 ceiling, actuals preserved, BSIS appendices and configurable softbound handling |

## Adviser Round 7 amendment

Q63–77 supersede earlier placement exits, suspension and reinstatement, including Auditor Q56–67. Keep withdrawal before confirmation, staff reassignment, evidence renewals and posting-specific takedowns. See [continuity](bsis-ojt-cross-role-draft.md#placement-continuity).

## Adviser Round 8 amendment

Student-only physical certificate delivery replaces portal submission. Accept the certificate at the program minimum even when totals differ. Use the final Narrative recording date. Completed placements cannot be reopened. See [Round 8](ojt-adviser-portal.md#round-8-decisions).

## Adviser Round 9 amendment

Automatic PEF delivery, Edited labels, no announcement acknowledgment, record-bound Adviser responses, no direct Adviser–Representative chat and manual scoped reports supersede earlier alternatives. Preserve the ten Adviser views and operational lists. Remove standalone analytics dashboards and comparisons.

## Cross-role audit amendments

The [audit register](../specification/DECISION_REGISTER.md) controls the release baseline. Audit D2.1 replaces earlier section grants and D2 C. Sections remain required enrollment records and view filters. D6 removes initial temporary passwords while preserving assisted recovery. D19 replaces Applied with With Placement. D20 excludes privacy request intake. D21 archives the policy drafts without replacements. Existing route names and frozen requirements describe history only.
