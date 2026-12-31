---
status: active
updated: 2027-01-01
updated_at: 2027-01-01T02:48:36+08:00
---

# Cross-portal workflows

Use the [glossary](../../GLOSSARY.md) for terms and the [decision register](superseded-requirements.md) for precedence. The portal plans describe role-specific views of shared records. These are product decisions, not evidence of shipped functionality.

| Shared reference | Owns |
| --- | --- |
| [Recruitment lifecycle](recruitment-lifecycle.md) | Branch intake, attempts, interviews, offers and competing paths |
| [Permissions and visibility](permissions-and-visibility.md) | Field sources, recipients, document access and revocation |
| [Notification matrix](notification-matrix.md) | Recipients, clocks, channel policy and safe delivery |
| [Company verification](company-verification-policy.md) | Claims, review, evidence, restrictions and MOA |
| [Student screens](student-portal.md) and [representative screens](employer-portal.md) | Navigation, interactions and role-specific presentation |

## Company Auditor handoffs

Use the [Auditor specification](company-auditor-portal.md), [delivery plan](company-auditor-portal-wbs.md) and [implementation gaps](company-auditor-portal-open-gaps.md) together.

| Trigger | Responsibility and handoff |
| --- | --- |
| Admin manages staff | Admin invites Auditors and protects the last active account. On deactivation, revoke access and requeue work without transferring decision authority to Admin. |
| Student proposes a host | The student's details register the company for business review. The Auditor records verification. The adviser reviews placement evidence and the student confirms. No representative account is required. |
| Representative registers or claims | The Auditor decides one package, reusing verified company evidence. The representative may recruit only while eligible. |
| Representative vacancy | Preserve verification and placements. Disable recruitment, cancel upcoming interviews and notify participants. Preserve applications for successor rescheduling. A later claim cannot reveal external placements. |
| Evidence or agreement changes | The Auditor reviews business evidence. The adviser owns MOA records, deployment and placement decisions. The Auditor sees authorized MOA status only. |
| Formal restriction | School or company restricts participation. Adviser records a hold. Preserve the placement and prior credit. |

## From discovery to deployment

| Handoff | Initiator and record | Receiving side and boundary |
| --- | --- | --- |
| Publish | A verified representative publishes a posting for a verified company. | Students see the shared role, workplace choices, target per location, real intake window and allowance classification. No monetary sort, schedule filter or company hours requirement. |
| Apply | School policy requires a resume and defaults to requiring an endorsement. The representative selects additional items from the school catalog. | Combine school requirements and approved posting additions once. Representatives cannot waive a school requirement. Use the same list for readiness, form, preview, validation and reviewer access. |
| Review | The student shares one attempt. | The representative sees that attempt and authorized history. Use the application thread for interviews, messages and offers. A message attachment does not satisfy a formal requirement. |
| Confirm internally | Student accepts the issued terms and any alternate branch. | Place the student at the accepted branch. Show Pending requirements and the LCC hours target. Cancel competing paths using the shared lifecycle. |
| Confirm externally | Student supplies workplace, schedule and proof of acceptance. The student registers a new host in the proposal for Auditor verification. Reuse valid verification. Adviser checks acceptance evidence and supervision. Student confirms after approval. | Create a placement without a posting, offer or representative access. Close competing recruitment privately. Reuse a verified company record without granting representative access, even after a later claim or replacement. |
| Establish MOA coverage | Student presents school terms first. Adviser reviews requested edits or company terms before proceeding. | Sign and notarize accepted terms. Confirm coverage or link an applicable shared agreement. A proposal alone grants no access. |
| Prepare initial folder | The student submits the [Q44 checklist](ojt-adviser-portal.md#initial-requirements). Reuse qualifying acceptance evidence. | Include the signed notarized MOA on short bond paper. Check institutional coverage and track physical receipt separately per item. Protect SCR, ID copies and COM. Retain unaffected approvals. |
| Enable recording and release credit | For an eligible BSIS placement, verify notarized MOA coverage separately from the folder. Allow attendance and WARs. | First valid duty in verified Week 1 sets the official start. Withhold credit until all required initial checks pass. Release eligible minutes once. |

Keep supervisor signatures and names on applicable forms only. No supervisor account, profile or reassignment approval. Use the [BSIS baseline](bsis-ojt-cross-role-draft.md#credit-and-eligibility) for both pathways.

## During and after placement

- Show official credited minutes plus authorized carry-over once. Exclude pending records. Remaining time cannot fall below zero. Lock the LCC program target before the OJT semester starts. Preserve it across semester boundaries under [Adviser Q29–32](ojt-adviser-portal.md#round-4-decisions). The company cannot edit official credit. For BSIS distinguish checking at 430 rendered from PEF eligibility at 430 officially credited.
- Student submits individual or accumulated signed Sunday–Saturday WARs. Adviser reviews each week, resolves missing rest and checks overtime letter coverage. Pending excess does not block verified regular time. Representatives cannot access individual records.
- After confirmation no role can cancel, terminate or transfer a placement in the first release. Handle critical cases and performance improvement outside Catalyst.
- Formal holds block restricted dates only. Normal expiry of coverage valid at the actual start does not interrupt the student. Check current coverage for new starts.
- At 430 BSIS official hours unlock PEF. Adviser signs and marks signed. Student obtains physical company evaluation and uploads the scan. Adviser records the result immediately when signed and scored. Student sees their own score. Follow [Round 8](ojt-adviser-portal.md#round-8-decisions) for student-delivered physical certificate, final Narrative recording date and irreversible completion.
- Keep the student placement record separate from the company roster. Track the official start and semester end separately. Semester end never stops authorized attendance. No company end date applies.

## Final decision round

The letters follow the final multiple-choice round. Use these decisions in both portals.

| Decision | Agreed behavior |
| --- | --- |
| D1 B | Keep intake open through the end of the seventh calendar day in Philippine time for either trigger. |
| D2 B revised for BSIS | Student proposes the actual schedule for Adviser confirmation. Signatory information stays on forms. |
| D3 C | After closing intake, the representative resolves remaining applications one by one before archiving. No separate Conclude recruitment action. |
| D4 A | Automatically cancel upcoming interviews, outstanding reschedule requests and reminders on withdrawal, rejection or competing closure. Notify both parties. |
| D5 C | Allow 30 calendar days after required company verification documents expire before restricting recruitment for that lapse. |
| D6 E | Keep external placements separate permanently. No automatic or manual link to a Company Representative. |
| D7 E | Immediately revoke representative access to rejected or withdrawn applicants’ documents and contact details. Keep only the attempt summary and outcome visible. |
| D8 A | Basic applicant profile. Use the submitted resume for additional professional information. |
| D9 A | If verification fails at scheduled publication, return the posting to Draft, notify the representative and require manual publication. |
| D10 C | Provide in-app notices, mandatory critical email and configurable routine email for representatives. |
| D11 B | Both portals use SvelteKit server loads and named form actions with Effect business layers under [ADR 0002](../adr/0002-six-layer-slices.md). |

## School policy follow-up

The planned [renewal rules](company-verification-policy.md#restrictions) preserve recruitment during timely review and block pending offer acceptance after a missed deadline. LCC must confirm this policy before production.

LCC must also confirm the [school sign-off items](company-verification-policy.md#school-sign-off) and critical representative email categories. Apply the [Round 5 restrictions](company-auditor-portal.md#round-5-decisions) for posting takedowns.

## Shared academic and account contracts

Follow [workflow lifecycles](../specification/WORKFLOW_LIFECYCLES.md) for first login, program ownership, verification and the shared placement path. Count deployment from verified Week 1 independently of credit clearance. Apply [business rules](../specification/BUSINESS_RULES.md) to original-cohort attribution, configuration locks, credit corrections and graduation. The D numbers earlier in this document belong to recruitment interviews.
