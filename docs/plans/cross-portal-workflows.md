# Student and Company Representative handoffs

Use the [glossary](../../GLOSSARY.md) for terms and the [decision register](superseded-requirements.md) for precedence. Both portal plans describe views of the same records. These are product decisions, not evidence of shipped functionality.

| Shared reference | Owns |
| --- | --- |
| [Recruitment lifecycle](recruitment-lifecycle.md) | Branch intake, attempts, interviews, offers and competing paths |
| [Permissions and visibility](permissions-and-visibility.md) | Field sources, recipients, document access and revocation |
| [Notification matrix](notification-matrix.md) | Recipients, clocks, channel policy and safe delivery |
| [Company verification](company-verification-policy.md) | Claims, review, evidence, restrictions and MOA |
| [Student screens](student-portal.md) and [representative screens](employer-portal.md) | Navigation, interactions and role-specific presentation |

## From discovery to deployment

| Handoff | Initiator and record | Receiving side and boundary |
| --- | --- | --- |
| Publish | A verified representative publishes a posting for a verified, unsuspended company. | Students see the shared role, workplace choices, target per location, real intake window and allowance classification. No monetary sort, schedule filter or company hours requirement. |
| Apply | School policy requires a résumé and defaults to requiring an endorsement. The representative selects additional items from the school catalog. | Combine school requirements and approved posting additions once. Representatives cannot waive a school requirement. Use the same list for readiness, form, preview, validation and reviewer access. |
| Review | The student shares one attempt. | The representative sees that attempt and authorized history. Use the application thread for interviews, messages and offers. A message attachment does not satisfy a formal requirement. |
| Confirm internally | Student accepts the issued terms and any alternate branch. | Place the student at the accepted branch. Show Pending requirements and the LCC hours target. Cancel competing paths using the shared lifecycle. |
| Confirm externally | Student supplies workplace, schedule, supervisor and proof of acceptance. Auditor verifies the organization when needed. Adviser reviews suitability and evidence. Student confirms after approval. | Create a placement without a posting, offer or representative account. Close competing recruitment privately. Reuse a verified company record without granting representative access, even after a later claim or replacement. |
| Prepare initial folder | For internal placements, representatives may supply signed acceptance and MOA evidence. External students submit company-issued copies through the school. | Make authorized matching evidence available in the student's draft. Preserve uploader, source and version. Student explicitly submits the complete folder. The adviser reviews each item independently. |
| Clear deployment | Adviser checks applicable signed and notarized MOA, acceptance, SCR, school requirements, company eligibility, workplace supervisor, dates, target and blockers. | Students can log attendance only after explicit clearance and official start. Representatives see the result and company obligations. Offer letter, acceptance form and MOA have distinct purposes. |

The supervisor is a person named on the placement and signed documents. A representative may also serve as supervisor. Record the supervisor's name, designation and contact on the relevant record. No supervisor login or separately managed supervisor directory is required. External requests already collect this information. For internal placements, the student enters the actual work schedule and supervisor information during pre-deployment. The assigned OJT Adviser verifies both before clearance.

## During and after placement

- Show official credited minutes plus authorized carry-over once. Exclude pending records. Remaining time cannot fall below zero. Use the LCC target snapshot. The company cannot edit official credit. Show 90% preparation reminders separately from eligibility for final submissions.
- Student records time and prepares the weekly report. The workplace supervisor signs the printed report. Student uploads the signed version. Adviser reviews and credits the week. The representative portal does not expose individual attendance, journal or weekly report contents.
- Student or authorized representative may request cancellation before deployment, including after clearance for a future start. Use termination after deployment. Adviser decides. A request alone neither ends the placement nor changes the target count.
- A hold preserves the single ongoing placement. Block attendance on held dates. Allow browsing during transfer. Restore applications and external registration only when the old placement actually ends, including when approval specifies a future end. Keep closed applications closed. Clear each replacement independently.
- At the hours target, unlock formal completion submissions. Accept a company-issued certificate or signed school template. Accept evaluation through authorized representative submission (internal only), permitted student handoff or sealed adviser receipt. Keep evaluation content confidential. The student submits the narrative report. Adviser decides completion.
- Keep the student placement record separate from the company roster. Never infer official start, end or completion from confirmation. For a transfer, distinguish time credited by the school from hours actually worked at the current company.

## Final decision round

The letters follow the final multiple-choice round. Use these decisions in both portals.

| Decision | Agreed behavior |
| --- | --- |
| D1 B | Keep intake open through the end of the seventh calendar day in Philippine time for either trigger. |
| D2 B | The student enters the actual schedule and supervisor during pre-deployment. The OJT Adviser approves them. |
| D3 C | After closing intake, the representative resolves remaining applications one by one before archiving. No separate Conclude recruitment action. |
| D4 A | Automatically cancel upcoming interviews, outstanding reschedule requests and reminders on withdrawal, rejection or competing closure. Notify both parties. |
| D5 C | Allow 30 calendar days after required company verification documents expire before restricting recruitment for that lapse. |
| D6 E | Keep external placements separate permanently. No automatic or manual link to a Company Representative. |
| D7 E | Immediately revoke representative access to rejected or withdrawn applicants’ documents and contact details. Keep only the attempt summary and outcome visible. |
| D8 A | Basic applicant profile. Use the submitted résumé for additional professional information. |
| D9 A | If verification fails at scheduled publication, return the posting to Draft, notify the representative and require manual publication. |
| D10 C | Provide in-app notices, mandatory critical email and configurable routine email for representatives. |
| D11 B | Both portals use SvelteKit server loads and named form actions with Effect business layers under [ADR 0002](../adr/0002-six-layer-slices.md). |

## School policy follow-up

The planned [renewal rules](company-verification-policy.md#restrictions) preserve recruitment during timely review and block pending offer acceptance after a missed deadline. LCC must confirm this policy before production. An explicit suspension still blocks confirmation.

LCC must also confirm the [school sign-off items](company-verification-policy.md#school-sign-off), critical email categories and handling of existing commitments during a representative vacancy or posting takedown.
