# Company Auditor portal

Working draft for the interview. Open questions remain proposals. See the [implementation plan](company-auditor-portal-wbs.md) and [current gaps](company-auditor-portal-open-gaps.md).

## Inherited rules

- Use [Company Auditor](../../GLOSSARY.md) for the school reviewer. Admin provisions staff and oversees access. The Company Representative acts for one company. The OJT Adviser decides academic suitability, clearance and completion.
- Apply the [verification policy](company-verification-policy.md). Check company legitimacy and representative authority in one registration decision. Reuse valid verification. Review possible duplicates, claims, replacements and protected changes. Keep approved values and prior evidence versions.
- A student can propose a host without a representative. Verify the company when necessary. Pass the result to the adviser. Never expose external placements to representatives, including after a claim, replacement or duplicate resolution.
- Approved companies with approved representatives publish directly. The Auditor can take down a specific posting with a recorded reason and notice. Keep ordinary closure, takedown and company suspension separate.
- Send expiry reminders 30, 14 and 7 days in advance. Allow 30 calendar days after required verification evidence expires. Keep the seven-day posting intake period and MOA validity separate.
- Suspension hides postings and blocks new applications, offers and confirmations. Notify affected parties and create an adviser review per placement. Preserve hours and active records.
- Keep ordinary adviser support, transfer requests, posting takedowns and suspension available independently of complaints.

## Round 1 decisions

| ID | Status | Direction |
| --- | --- | --- |
| Q1 B | Confirmed | Admin invites one or more Company Auditors who serve all of LCC. |
| Q2 | Confirmed | Prioritize actionable work on Dashboard. Include Verification, Companies, Internship Postings, Reports, Activity History and Settings. Provide notifications and contextual messaging. Keep Agreements out of the sidebar. |
| Q3 B | Confirmed | Auditors claim verification requests from a shared queue. Only one Auditor owns a request at a time. Admin can reassign work. |
| Q4 A | Confirmed | One Auditor makes the combined registration decision under Q24. No second approval. |
| Q5 | Deferred | Leave a dedicated conflict workflow outside this planning round. Preserve existing safeguards. |
| Q6 | Future release | Defer student complaints across all portals. Revisit ownership and routing if company volume and school needs justify the feature. |
| Q7 B | Confirmed | The OJT Adviser manages all MOA records, coverage, validity, renewal and placement checks. The Auditor has no MOA decision authority. Q7.1 A removes the Agreements page. Show read-only MOA status on the company profile. |
| Q8 A | Confirmed | Provide scoped CSV exports for the seven reports below. Defer native Excel and formatted PDF to a possible future phase. |

Reports cover company registry, verification performance, company participation with and without representatives, internship postings, recruitment, document compliance and MOA monitoring. Limit MOA reporting to authorized status data.

## Round 2 decisions

### Verification queue

- Q9 A. Use one queue for new company registrations, student proposals for external hosts, claims, representative replacements, protected changes and document renewals. Filter by type, status, submission date and assigned Auditor.
- Q10. Offer All requests, Unassigned, My reviews, Awaiting revision, Resubmitted and Completed. Default to My reviews when the Auditor has active assignments. Otherwise open Unassigned. Completed includes approved, rejected and withdrawn requests.
- Q11 C. Before claiming, show only the reference, company name, organization type, industry, city and province, request type, submission date, waiting time, completeness and possible duplicates. Protect personal details and evidence on every route.
- Q16 A. Display waiting time and prioritize older submissions. LCC has no processing target in this plan. Releasing an assignment does not decide the request.
- Q17 C. Automatically return inactive assignments to Unassigned. Preserve review progress and history. Keep Admin reassignment available.
- Q18 A. Route corrected submissions back to the original Auditor by default. Allow reassignment if unavailable. Resolve timer rules and ownership exceptions in the next round.

### Review workspace

- Q12 C. Show the request reference, company, type and status above Company details, Representative, Documents, Locations and Review history. Pair the selected item with its preview. Provide Request revision, Reject and Approve actions.
- Q13 C. Flag only documents that need correction. Keep the affected version and applicant instructions together. Avoid mandatory acceptance clicks on every file.
- Q14 B. Check objective completeness automatically. Require one final confirmation that the Auditor reviewed the applicable requirements. The Auditor judges authenticity and makes one decision on the package.
- Q15 C. For external proposals, support Auditor uploads, official source references and verification notes. Require sufficient evidence before verification. Keep the adviser suitability review separate.
- Q19 A. Keep internal notes available to authorized reviewers across handoffs. Separate notes from applicant feedback. Exclude them from student and representative views, attachments, exports and notifications.

## Round 3 decisions

- Q20 C, Q21 B and Q23. Return work to Unassigned after five calendar days without meaningful review activity. Document review, a saved note or a clarification request counts. Opening a page does not. Remind the owner one day before release and notify them on release. This timer affects ownership only.
- Q22. Pause the inactivity timer and suppress release reminders while awaiting applicant revisions. Start a fresh five-calendar-day window for the assigned Auditor on resubmission.
- Q24. For new representative-led registrations, check both sets of evidence and issue one decision. If authority evidence needs correction, return the whole request and preserve valid files. Keep company and account identities distinct for student proposals, claims and replacements.
- Q25 C, Q26 C and Q27 A. Require feedback for each affected field or file. Allow an optional summary and unlimited revisions without a submission deadline. Preserve earlier versions and the independent evidence renewal clock.
- Q28 B and Q29 D. Require a reason category and explanation. Cover false documents, unverifiable business, invalid authority, school ineligibility, confirmed duplicate and Other. Permit new attempts for correctable issues. Require school clearance for suspected fraud or serious violations.
- Q30 B and Q31. Compare names, addresses, identifiers, branches and verification history side by side. The Auditor resolves possible matches. Never merge or reject automatically. For a verified unrepresented company with current evidence, review only the claimant's authority.
- Q32 B. The incoming representative selects the company and submits proof of authority and a replacement reason. Notify the outgoing representative on submission. Only the Auditor approves replacement. Reuse valid company evidence. No outgoing consent or Admin approval is required.
- Q33 and Q34. Keep current access until approval unless separately restricted. Transfer authority and operational responsibility for postings, applications and internal interns together. Revoke outgoing sessions and file grants, preserve authorship and history, and notify both parties. Never expose external placements.

## Round 4 decisions

### Company directory

- Q35. Include student and representative submissions. Show company, industry, location, representative and status. Filter by verification status, industry, organization type, location, representative presence, active postings, document compliance and MOA status.
- Q36. Offer Overview, Locations, Representative, Documents, Internship postings, Recruitment and Activity history. Include read-only MOA status in Overview, prior representatives, document versions, posting history and decisions. Apply evidence access rules to each tab.
- Q37 A. Show aggregate recruitment and placement statistics. Limit individual student details to those necessary for an authorized verification request. No student roster or academic files.
- Q38 B and Q39 B. Only students and representatives submit companies. Auditors cannot create companies or directly edit verified details. Representatives submit corrections for review. The correction path for unrepresented companies remains open.
- Q40 A. Continue recruitment using approved information during protected changes unless another restriction applies.
- Q41 C. Mark confirmed duplicates and resolve associated records manually. Preserve history. Never automatically merge records or transfer authority.

### Evidence settings and eligibility

- Q42. Configure document names, instructions, organization types, required, optional or conditional status, alternatives, expiry tracking, file formats and size limits.
- Q43 C. Apply new requirements to new applications. Preserve the checklist used for each submission. Send separate compliance requests to existing companies when needed.
- Q44 B and Q45. Follow the [renewal rules](company-verification-policy.md#restrictions). A timely renewal under review preserves recruitment eligibility subject to LCC sign-off. A missing submission triggers restrictions on day 31.

### Company lifecycle

- Q46 B. Show Pending verification, Needs revision, Verified, Rejected, Suspended or Archived. Show last recruitment activity. Inactivity alone never changes verification.
- Q47. Require an archive reason. Block archival while any posting is active, application or offer is unresolved, internal or external placement is ongoing, or verification or replacement request is pending. Hide archived companies from ordinary discovery and new registration choices. Preserve authorized history.
- Q48 B. On restoration, reuse previous approval only if all applicable evidence remains valid. Request only missing, expired or outdated evidence. Restoration cannot clear a separate restriction.
- Q49 B. Auditors may archive companies only. Handle authorized disposal separately under school retention policy.

## Future release

Exclude student complaint forms, routing, investigation tools, alerts and reports from the first release. Preserve the [earlier ideas](student-portal.md#confidential-concerns) for later discussion.

## Remaining interview branches

After each round, record accepted rules here and update the work items and gaps. Ask only questions whose dependencies are settled.

1. Staff continuity, access changes and staff profile.
2. Manual duplicate resolution and corrections without a representative.
3. Returned renewals after day 30 and compliance follow-up.
4. Posting investigation, takedown, outstanding commitments, representative vacancies, suspension, reinstatement and appeals.
5. Reports, audit access, notifications, accessibility, failure recovery and final walkthroughs across roles.

## Requirements basis

Read the [functional scope](../requirements/Catalyst-Functional-Requirements-v6.md#company-manager) alongside the [superseded rules](superseded-requirements.md) and [shared decisions](cross-portal-workflows.md). The historical [glossary](../requirements/GLOSSARY.md) and [schema audit](../requirements/schema-audit.md) describe earlier terminology and structures. Use the [non-functional baseline](../requirements/Catalyst-Non-Functional-Requirements-v2.md) for verification targets. Reconcile the draft [privacy notice](../requirements/Catalyst-Data-Privacy-Notice.md) and [terms](../requirements/Catalyst-Terms-and-Conditions.md) with current roles and direct publication before institutional sign-off.
