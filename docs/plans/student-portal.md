# Student portal delivery plan

Use the [cross-role specification](../specification/SYSTEM_OVERVIEW.md) for shared behavior. [Audit D1–D22](../specification/DECISION_REGISTER.md) supersede conflicting interview answers.

**Status** Rounds 1–13 approved, including all nine [Round 13 decisions](#round-13-decisions). See the [route and screen inventory](#route-and-screen-inventory), [delivery order](#delivery-order) and [evidence and decisions](#evidence-and-decisions). [student-portal-wbs.md](student-portal-wbs.md) tracks execution.

Use the [shared handoffs](cross-portal-workflows.md) and [recruitment lifecycle](recruitment-lifecycle.md) for rules that affect both portals. The [Company Representative plan](employer-portal.md) describes the other side. The [open gaps](student-portal-open-gaps.md) distinguish approved decisions from current implementation.

## Round 1 — Agreed direction

- Compare the requirements, current implementation and school practice for each workflow. Record the reason for each decision. Neither written requirements nor existing code wins by default.
- Give students a dedicated experience using the Catalyst design system.
- Review the desktop design first. Review the same states on mobile before shipping each feature.
- Give students two equal ways to start. They can find an internship or register one they secured independently.
- Keep destinations predictable. Adapt the main action and available tasks to the student's stage.
- Plan the entire lifecycle and deliver it in working increments. Leave AI enhancements for later.

## Round 2 decisions

- Use a desktop sidebar and a warmer career-oriented design with company identities, progress, timelines and a clear next action.
- Keep upcoming OJT destinations visible. Explain the prerequisite and link to the action that unlocks it. Enforce restrictions on the server.
- Allow browsing and saving during an ongoing placement. Explain why new applications are blocked.
- After planning, review interactive desktop prototypes across the journey, then mobile layouts, before production integration.

### Final navigation approved in Round 2.1

The sidebar has 14 destinations in this order. Home stands alone above the three groups.

| Group | Destination | Purpose |
| --- | --- | --- |
| — | Home | Next action, progress, deadlines and two equal starting choices |
| Internships | Explore internships | Recommendations, search, filters, postings and verified company profiles |
| Internships | Saved | Bookmarks and named searches that rerun against current postings |
| Internships | My applications | Applications, interviews, offers, withdrawals and history |
| Internships | External internship | Registration, verification, review, corrections and confirmation |
| My OJT | My placement | Company, adviser, clearance, official start and semester end reference and links to requirements and OJT inquiries |
| My OJT | Requirements | Initial folder, additional and final requirements, returned work, revisions and approval history |
| My OJT | Daily journal | Private notes and accomplishments |
| My OJT | Time records | Enter attendance and breaks once. Review calculated hours and approval status. |
| My OJT | Weekly reports | Use time records to prepare, print, submit and revise signed weekly reports without entering hours again |
| My OJT | OJT records | Hours summary, completion, prior placements and links to final evidence in Requirements |
| Resources | Forms and templates | Download school documents and read instructions |
| Resources | Announcements | School and adviser announcements |
| Resources | Help and requests | Account and academic corrections, OJT inquiries, general support and request history |

**Header** includes breadcrumbs, Inbox and Notifications. Inbox groups authorized record conversations with unread indicators and links to the original records. It has no unrestricted direct messages. Notifications link to events and required actions.

**Account dropdown** contains My profile, Résumé and documents, Account security, Notification preferences, Privacy statement, Terms and conditions and Sign out.

Home and Explore internships link to External internship. My placement links to the same OJT inquiries tracked in Help and requests. Preserve these destinations as the student's stage changes.

Test the labels in the prototype. A student should be able to find an external request, correct returned work, see approved hours and request help without relying on a notification.

## Round 3 — First login, onboarding and profile

All eight decisions are approved. These describe the target experience.

1. After activation and sign-in, require current Terms acceptance and privacy acknowledgment. Show a short, prefilled, resumable welcome flow without the sidebar. Review school details, personal information and internship preferences in order. After onboarding, send returning students to Home once policy checks pass.
2. Verify the activation link, set a permanent password and complete first-login email OTP before onboarding. Require school information review, one-time completion of missing birthday and gender, and a phone number. Protect birthday and gender afterward. Address, postal code, photo, skills, preferences, résumé and endorsement are optional during onboarding. Recruitment documents do not block browsing or external registration.
3. Let students request a correction during review and continue onboarding. Show pending requests. Restrict only transactions whose eligibility depends on the disputed information.
4. Use Overview, Personal information and Skills & preferences sections with independent edits and saves. Students can edit their photo, phone, residential address, postal code, skills and preferences. Student ID, legal name, birthday, gender and account email changes require Admin approval. Verify a new email address. Show program, year, section, enrollment, assigned adviser and official hours as read-only. Route corrections through Help and requests.
5. Provide a personal résumé and supporting document library with upload, preview, download and replacement. Allow selection or new uploads when applying. Preserve the submitted version for each application when the student replaces a file.
6. Adopt option D. The school configures the endorsement letter requirement. Default to requiring it for every internal application. Require a résumé when applying. Representatives may add school-approved items. They cannot remove a mandatory school requirement. Use the combined list for readiness, selection, preview and server validation.
7. Offer a searchable skills catalog, suggestions for missing skills and preferred locations. Review suggestions before adding catalog entries. Keep matching rule-based and work onsite.
8. Show a readiness checklist on Home and My profile for the relevant pathway. Distinguish optional improvements from missing prerequisites. Students registering outside internships see their own evidence needs.

Use a basic applicant profile with name, optional photo, program, year, LCC hours, skills and résumé. Students can include relevant experience, certifications and portfolio links in the résumé. See [application disclosure](permissions-and-visibility.md#application-disclosure) for separately authorized contacts and files.

## Round 4 — Student home and lifecycle states

All ten decisions are approved.

1. Keep one adaptive Home at `/student`. Show readiness and both paths after onboarding, recommendations while exploring, interviews and offers while applying, and review progress for external registration. After confirmation show initial requirements, then clearance status, active work, final review and completion. Interrupted placements show hold details and support contacts.
2. Choose one primary next action with a reason and any real deadline. Keep other tasks accessible. Default priority runs from critical restrictions to expiring offers and imminent deadlines, returned work, mandatory requirements, daily and weekly work, then readiness and discovery.
3. Show a horizontal journey tracker with completed, current and upcoming milestones linked to relevant details. Distinguish internal offer confirmation from external registration and verification. Both paths distinguish MOA recording access from initial clearance for credit.
4. Show segmented progress on Home and separate rendered and verified bars in OJT records. Label held, pending, excluded and officially credited minutes separately. Show remaining official credit against the locked target. Omit percentages when the target is missing.
5. Give active students direct links to today's attendance, private journal and current weekly report, with the state of each. Use manual attendance and keep journal entries optional.
6. Show up to five upcoming offer expirations, interviews and submission deadlines in chronological order. Link to the complete schedule. Use only recorded dates or configured school rules.
7. Show up to three recommended internships with plain reasons based on program, skills and preferred location. Keep all available postings accessible. Remove recommendations from primary Home after confirmation.
8. Show up to three recent authorized announcements, including before placement, and five personal activity entries. Link to the corresponding records.
9. Celebrate official adviser-approved completion with company, hours, completion date, approved requirements and links to records and submitted documents. Preserve historical access.
10. Keep the desktop layout spacious. Lead with greeting and status, then primary action, journey or hours progress, stage-specific activities and supporting updates. Omit empty widgets.

### Home acceptance checks

- A pending offer can surface without a placement. Failed reads show a retry and never imply that an opportunity, requirement or placement is absent.
- Confirmation alone never authorizes attendance. Show the official start date only when recorded.
- Test simultaneous deadlines, missing targets, returned work, interruption and approved completion. Verify that pending time never reduces official remaining hours.

## Round 5 — Internship discovery and saved opportunities

All fourteen decisions are approved.

1. Use a desktop split view with results on the left and selected posting on the right. Preserve search and scroll position as selection changes. Give each posting a shareable URL and a dedicated mobile detail page.
2. Offer Recommended, All internships and Companies tabs. Start on Recommended with sufficient profile information and All internships otherwise. Keep Saved in the sidebar.
3. Allow browsing across programs, year levels, enrollment and placement states. Explain application restrictions before the form. Link to an existing application or missing documents as appropriate. Recheck eligibility at submission.
4. Search title, company, skills and description. Filter by municipality, program, skills, industry, allowance classification, closing period, expected start and eligibility. Group secondary criteria under More filters. Show onsite as fixed. Sort by best match, newest, closing soon or target slots.
5. Rank eligible opportunities first in recommendations. Start with configurable weights of 40% program compatibility, 40% skills and 20% preferred location. Account for missing information and distinguish required and preferred skills. Validate ranking against realistic profiles.
6. Explain concrete matches and other skills mentioned. Hide numerical scores. Matching alone never disqualifies a student.
7. Show logo, verified company name, title, eligible locations, onsite arrangement, skills, target slots, effective closing date and Save. Use With allowance, Without allowance or To be discussed. Omit monetary amounts and payment periods.
8. Include branch targets, deadlines, optional start date, eligibility, matching reasons, duties, qualifications, required and preferred skills, company link and approved application documents. Keep Apply and Save accessible. Offer a full-page view.
9. List active verified companies even without internship postings. Support search, industry and location filters. Reuse the directory for external company lookup.
10. Show logo, registered name, verification, overview, industry, business location, website, active internship postings and public recruitment information. Restrict representative details, evidence and internal assessments. Defer ratings and reviews.
11. Separate available and unavailable bookmarks. Explain closed intake and restrictions where authorized. Allow removal and respect archive restrictions.
12. Let students create, rename, update, rerun and delete named searches. Store criteria only and fetch live results. Use the opt-in digests in Round 11.
13. Include a published posting while at least one branch accepts applications and the company remains verified. Allow submissions throughout the seven-day grace period after the posted deadline or branch target. Use the earliest effective cutoff. Reflect extension, Keep open, cancellation and reopening using the [shared intake rules](recruitment-lifecycle.md#two-independent-clocks). Preserve history after closure. Existing offers retain their own expiry.
14. Paginate at 20 results. Preserve selection, keywords, filters, sort, page and tab in the URL. Restore browsing context after leaving a result. Show loading placeholders while results change.

### Discovery acceptance checks

- Verify browsing without enrollment, program mismatches, missing preferences, closed bookmarks and a saved search whose results change.
- Check direct links and list visibility against the same rules. Confirm that changing the URL cannot reveal unpublished records.
- Test a five-slot target with ten valid acceptances, staggered branch closures, grace after the deadline, manual closure during submission and reopening. Verify identical intake rules on discovery, saved results, details and submission.

## Round 6 — Applications, interviews, offers and placement confirmation

All sixteen decisions are approved.

1. Open a dedicated application page with three steps. Prefill application details, select documents, then review and submit. Preserve progress between steps.
2. Autosave meaningful changes privately, including document selections and the message. Support resume and explicit discard. Select one accepting location per application. Check current eligibility and branch intake on submission. Allow only one ongoing application per student and posting across branches.
3. Offer an optional message to the company representative of up to 1,000 characters. Preserve the submitted copy.
4. Preview the named recipient, authorized student information, relevant skills and exact document versions. Require an application-specific sharing acknowledgment and record it. Exclude private journals, residential details, unrelated files and internal records.
5. Redirect to the application detail after submission. Show a concise success toast and keep company, position, timestamp and next steps visible on the page.
6. Organize My applications into All submitted applications, Drafts, Active, Interviews, Offers and History. Highlight pending offers and approaching interviews. Use compact rows with contextual actions.
7. Show each attempt’s original terms, documents, message, posting link, chronological timeline, next actor, authorized conversation and withdrawal action when allowed. Keep previous attempts distinct. Rejection or withdrawal immediately limits the representative to a summary and outcome. The student retains their own authorized history. Exclude ratings and private recruiter notes.
8. Distinguish Submitted, Under review, Shortlisted, Offer received, Offer accepted, Offer declined, Offer expired, Rejected, Withdrawn and Closed. Show Interview scheduled as an event and indicator alongside the application state.
9. Keep each interview’s mode, time, duration, location or link, instructions and changes. Support individual onsite, phone and video meetings. RSVP is optional. Students can attend without replying. No automatic rejection for absence. Withdrawal, rejection or competing closure cancels upcoming interviews, pending schedule requests and reminders. Notify both parties. Keep the original appointment pending the company representative’s decision on a reschedule request. Ask for confirmation again when a meeting changes.
10. Allow withdrawal of an ongoing application before placement confirmation. Confirm the consequence, accept an optional reason, withdraw its pending offer and preserve history. No withdrawal after confirmation.
11. Apply the posting's reapplication setting after rejection or voluntary withdrawal. A permitted new attempt preserves previous attempts and requires an open posting and current eligibility. Prevent duplicate ongoing submissions. Declined and expired offers allow another offer on the same application. Under the [renewal rules](company-verification-policy.md#restrictions), students may attend existing interviews during an evidence restriction. Block new applications and offer acceptance. Explain the restriction without disclosing private company documents.
12. Allow concurrent offers across applications. Compare up to three by role, offered branch, allowance classification, expected start and response deadline. Flag any location change and require explicit consent to that branch.
13. Show each offer’s original terms, duties, exact expiry in Philippine time, requirements, optional message, downloadable offer letter and optional company PDF. Request extensions in the application conversation. Enforce expiry at the exact deadline on the server. Only a granted extension changes it. Retain all versions.
14. Confirm a decline with an optional reason. Record the decline and keep the application available for a subsequent offer.
15. Preview the actual number of affected applications, offers, interviews and external requests. Require explicit acknowledgment. Recheck eligibility, authorization, offer validity and single-placement rules. Honor valid offers above target and after ordinary intake closure. Confirm one placement, close competing paths and cancel competing interviews atomically. Other companies see only “This student is no longer available for this internship.”
16. Redirect to My placement with confirmation, company, role, adviser, target hours, initial requirements, clearance status and links to affected records. Guide the student to prepare the initial folder. Attendance requires confirmed notarized MOA coverage and recording eligibility.

### Recruitment acceptance checks

- Verify that drafts are private, a closed posting blocks submission and replacing a library document leaves a submitted copy intact.
- Exercise interview rescheduling, competing offers, delayed expiry processing, successive offers and reapplication after both rejection and withdrawal.
- Race two acceptances and internal versus external confirmation. Verify one placement per student, consistent competitor closures, no early attendance and no disclosure of a competing company.

## Round 7 — External internship registration and confirmation

All seventeen decisions are approved.

1. Keep external registration separate from recruitment and the initial folder. Students can propose hosts without a representative account. The student registers the host details in the same proposal under [Q83](company-auditor-portal.md#round-7-decisions). No second company form is required. No posting, synthetic application, internal offer or default recruitment documents are required. Both paths join after placement confirmation.
2. Use four steps covering company, internship, documents and final review. Validate each step and use a vertical desktop stepper with compact mobile progress.
3. Search before proposing a company. Reuse approved details as read-only and flag discrepancies for the Company Auditor. The representative submits protected corrections. For hosts without a representative, students may propose corrections with evidence for Auditor approval. Keep approved details unchanged until approval. Reuse current verification unless reverification is required.
4. Check normalized names, address, domain, contacts and available registration identifiers. Suggest authorized matches and send possible duplicates for Company Auditor review. Never merge automatically or expose private submissions.
5. Require registered name, industry, address, city or municipality, business email and phone, representative name, position and at least one contact channel. Allow an exception process for missing official channels. Never substitute student contacts. Website and description are optional.
6. Require position, responsibilities, onsite work location and schedule. Support copying the business address. Proposed start, allowance and notes are optional. Verified Week 1 establishes the official start.
7. Collect paper signatory details only where the form requires them. Do not require a supervisor profile.
8. Require at least one school-approved acceptance document before submission. Capture the type and version for adviser verification. The school configures acceptable evidence.
9. For unavailable company verification papers, allow an explanation or direct company delivery to school. The Auditor can record evidence. The Auditor can verify the student-submitted company record without a representative account. Approval still requires completed verification.
10. Autosave incomplete steps privately, including before company selection or proof upload. Allow resume and discard. Enforce one ongoing request including drafts and validate fully on submission. Adapt storage to support partial drafts without placeholder data.
11. Allow parallel internal recruitment until the first successful placement confirmation closes the competing path.
12. Require Company Auditor verification when needed, followed by adviser review of supervision and acceptance evidence without a program relevance test. Record independent outcomes and review history. Route valid existing verification directly to adviser review.
13. Needs revision continues the request with field-specific feedback. Rejection ends the attempt with reasons. Allow a new attempt when permitted. Preserve versions and reconsider only approvals affected by changed facts.
14. Lock submitted information during review. Allow requested corrections, reviewer-mediated change requests and confirmed withdrawal with optional explanation before confirmation. Preserve history.
15. After approvals, require explicit student acknowledgment of approved terms and competing records affected. Atomically recheck verification, eligibility, current approvals and one ongoing placement. Create the external placement only then, preserve source and terms, close competing applications, withdraw competing offers and cancel upcoming competing interviews. Use the same generic unavailability notice as internal confirmation. Exclude external confirmations from posting target counts. Require separate deployment clearance.
16. Reuse an authorized approved document version in the initial folder when it satisfies the applicable requirement. An alternative acceptance letter may still require the official form. Clearance remains a separate decision.
17. Preserve registration, evidence versions, verification, adviser decisions, corrections, confirmation and placement link. Retain rejected and withdrawn history under retention policy. Neither the student nor the adviser can link an external placement to a Company Representative. A company claim never grants access. Block new registration during an ongoing placement.

### External registration acceptance checks

- Resume a partial draft, detect an ambiguous company match without leaking contacts and test direct school verification when company papers are unavailable.
- Test both review paths, changed evidence, withdrawal, stale approval and failed eligibility before confirmation. No review alone creates a placement.
- Race both confirmation paths and verify one placement. Test qualifying and non-equivalent evidence in the shared initial folder.

## Round 8 — Requirements, templates, revisions and deployment clearance

All eighteen decisions are approved for the product plan. Validate school policy defaults with the institution before production.

1. Group Requirements by Initial requirements, During OJT and Final requirements. Link to Time records and Weekly reports for structured work. Explain upcoming prerequisites.
2. Follow the [initial requirements](ojt-adviser-portal.md#initial-requirements). Submit five items. Include the Acceptance Form, signed and notarized MOA, signed and notarized SCR, both valid ID copies together on one sheet and the fourth-year first-semester COM copy. Use short bond paper for the MOA, SCR, combined student and parent or guardian IDs, and COM copy. Use the résumé and endorsement for company applications. Include the résumé again in the final Narrative. Reuse qualifying acceptance evidence from either path. Only the student submits the complete folder.
3. Advisers configure requirements for all their assigned sections with name, instructions, stage, mandatory status, deadline, frequency, file formats and size, template version and deployment or completion effects. Protect school-wide mandates.
4. Download the blank MOA template from account activation. The Adviser checks applicable institutional coverage for the folder. Follow the [school template process](ojt-adviser-portal.md#school-and-company-agreement) for a new agreement. Default to a company representative signature on acceptance, school and company signatures plus notarization on the MOA, and student and parent or guardian signatures plus the required attorney seal on the SCR. Retain originals for school presentation as required. No electronic signing in this release.
5. Use a desktop side panel and full-screen mobile view for instructions, status, deadline, constraints, assigned template, preview, upload, previous versions and feedback.
6. Standardize drag and drop, file selection, permitted mobile capture, progress, preview, replacement, removal and validation feedback. Default to PDF only, 10 MB per initial document. Convert captured pages to PDF before submission. Enforce purpose-specific limits, server checks, scanning, private storage and authorized downloads.
7. Autosave completed uploads to a private cross-device draft. Require explicit submission for adviser access and confirmation to discard the folder.
8. Follow the Adviser’s physical, digital, both or either setting per item. Record physical receipt separately. Accept linked MOA coverage and avoid duplicate uploads. Submit a complete folder, review documents individually and resubmit a complete revision with only affected files changed. Carry forward unchanged valid approvals and document versions.
9. Use Missing, Draft, Ready, Submitted, Under review, Needs revision, Rejected, Approved, Superseded, Waived and Not yet available. Show accessible labels, feedback and next actions.
10. Require actionable per-document feedback for revision or rejection. Preserve every submitted version, reviewer, decision and timestamp. Keep discussions separate from official decisions.
11. Adopt configurable deadline enforcement, option C. Default to allowing late submission with a late marker, option B. Strict deadlines support documented exceptions.
12. Support requirement-specific extension and exemption requests where permitted. Capture reason, proposed deadline when relevant and optional evidence. Record the authorized decision and protect mandatory school rules.
13. Forms and templates lists endorsement, acceptance, MOA, SCR, Apprentice Ledger, Weekly Accomplishment Report and Performance Evaluation Form. Show applicable versions, publication dates, instructions, downloads and locked prerequisites. Link from requirements. Use the BSIS 430-credit threshold. Offer general and named endorsement letters.
14. Assign the latest applicable template to a new requirement. Preserve assigned versions for drafts, submissions and approvals. Critical replacement requires explicit reassignment, a reason and notification.
15. On a confirmed, eligible placement, enable attendance and signed WAR submission with Adviser-confirmed notarized MOA coverage, including an applicable linked agreement. Enforce assignment, schedule, authorized dates and holds. Do not wait for the complete initial folder or a verified Week 1 date.
16. Show recording eligibility separately from official credit. The first valid duty date in verified Week 1 establishes the official start. Withhold all credit until mandatory initial checks pass, then count eligible verified time once without resubmission.
17. Correct approved evidence through a reasoned request and proposed replacement. Preserve prior decisions and versions. The adviser assesses clearance impact. A request alone never revokes an active placement.
18. Show recording access, outstanding credit blockers, proposed and verified dates, semester reference, company, Adviser, target and next action on Home and My placement.

### Deployment acceptance checks

- Submit the Q44 folder, return only the SCR and verify the next revision retains all unaffected approvals. Check history and privacy of draft replacements.
- Exercise template changes during signing, strict and late deadlines, authorized extensions, exemptions and corrections after approval.
- With an approved notarized MOA and pending SCR, record work and submit Week 1. Verify the start and hold credit until the SCR clears. Without coverage block entry. Test duplicate releases and held dates.

## Round 9 — Daily journal, time records, Ledger, weekly reports and official hours

All 26 decisions are approved. Use Philippine calendar dates and integer minutes across all roles.

### Private journal

1. Only the student can read journal text. Never submit it automatically. Copy only student-selected material into reports. Report edits never write back to the journal.
2. Journaling is optional. Home may encourage it. Students can record attendance, write accomplishments manually and earn credit without journal entries.
3. Provide a calendar, recent entries, personal search and an autosaving plain-text editor. Allow one entry per placement date up to 4,000 characters, editing, deletion and copying selected content to a report.

### Attendance

4. Use manual attendance entry with signed weekly evidence (option A). Omit live timers, GPS and location tracking for this release.
5. Support up to six non-overlapping work intervals per day. Validate on the server.
6. Offer a simple start, end and break duration or multiple intervals. Calculate net minutes automatically. Exclude gaps once and never deduct them again as breaks.
7. For BSIS aggregate net intervals by Philippine day. The first eight hours are regular. Record excess as overtime even while pending. Submit a student-written letter signed by the company or supervisor with dates or placement-wide coverage and optional conditions. Show the decision and covered hours.
8. Respect the approved schedule on weekends and holidays. Flag off-schedule entries for adviser review and require explanations when applicable.
9. Permit backdating inside authorized periods under the applicable late-entry rules. Reject future dates and unfinished future intervals. Lock submitted and approved records except through authorized revisions.
10. Split overnight work at Philippine midnight. Attribute minutes to the correct calendar dates and validate both dates, including across reporting weeks.
11. Allow copying prior or usual schedules as prefills only. Require explicit review and save for the actual day. Never create assumed attendance.

### Weekly Accomplishment Reports (WAR)

12. Use Sunday–Saturday weeks starting with the first eligible duty week. Mark Worked, Absent, No Duty or Day Off. Require a rest day or nonworking holiday/company closure per full week. Absence and blanks do not qualify. Flag seven duty days for Adviser resolution. Exempt partial first and last weeks.
13. Derive editable report drafts from structured time records. Derive hours once. Allow manual accomplishments or deliberate copies from the journal.
14. Require meaningful accomplishments for each worked day before finalizing. Allow incomplete drafts and omit that obligation on days without attendance.
15. Generate and preserve a printable PDF using the assigned school template version. Include school, student name and ID, program, section, company, supervisor, week, daily attendance and accomplishments, total and signature fields.
16. Print, obtain a physical supervisor signature, scan or photograph and upload the signed PDF. Require signed evidence for submission. Defer electronic signatures.
17. Bind the submission to the exact structured version and generated PDF. Material edits invalidate the prior version for submission and require regeneration and a new signature. Preserve prior versions. The adviser checks the signed copy against the structured report.
18. Require corresponding time records, accomplishments, signed WAR and student accuracy acknowledgment in one review package. Lock submitted records during review.
19. Submit one or several signed weeks for announced or voluntary checking. Preserve individual decisions and day feedback. A disputed report can be returned independently. Verify regular time while overtime awaits authorization. Exclude denied excess only. Apply newly covered verified minutes once.
20. Preserve evidence, feedback, decisions and time record versions on return. Require fresh signatures for material changes. Allow a clearer scan of an unchanged signed report without another signature.

### Apprentice Ledger

21. Prefill the Apprentice Ledger with available authorized student and placement fields. Student completes private details and dated department rotations on the form only. Preserve separate review and correction. Neither Ledger nor DTR supplies additional hours.
22. Allow authorized advisers to configure applicable frequency and deadline (option D). No universal frequency is assumed.

### Official hours and history

23. Apply the [BSIS credit rules](bsis-ojt-cross-role-draft.md#credit-and-eligibility) to eligible verified minutes and authorized carry-over counted once. Preserve the [locked target](ojt-adviser-portal.md#round-4-decisions). Compute remaining minutes as max(0, target minus credit). No individually editable total.
24. Preserve actual work above the 500-hour BSIS credit ceiling. Show excess credit above 486 separately. Cap visual completion at 100%. The 430-hour PEF threshold is independent of final submission.
25. Before completion message the Adviser on the approved WAR. Adviser can reopen it directly. Resubmit corrected evidence and recalculate credit once. A wrong printed total requires correction. Mark late only against an explicit deadline.
26. Show totals and source records in OJT records with weekly breakdown, daily records, corrections and carry-over linked to prior placements.

### Hours acceptance checks

- Confirm journal isolation and optionality. Round-trip split shifts and break deductions. Test overnight work across Sunday, the placement boundary, overlapping and future intervals, off-schedule work and overtime review.
- Reject signed reports without matching records. Test stale print versions, duplicate submission, clearer scans, corrected weeks and day-level returns. Credit a week once and only after approval.
- Reconcile totals across student and assigned Adviser views. With 240 approved hours, 40 carried and 24 pending against 480 required in a separate example program, show 280 official and 200 remaining. Test excess hours, missing targets and corrections across the completion threshold.

## Round 10 — Completion requirements, final clearance and historical records

All 24 decisions are approved for the product plan.

### Eligibility and certificate

1. Show instructions early. For BSIS open the PEF at 430 credited hours and remaining formal final submissions at 486. Completion still requires an Adviser decision.
2. Default to three independently reviewed mandatory items, the Certificate of Completion, Performance Evaluation Form (PEF) and Narrative Report. Allow additional scoped requirements. Copies in the compilation do not replace individual approvals.
3. Show a linked checklist of unresolved mandatory obligations across stages, including required Ledger, returned reports, eligibility-affecting corrections and placement restrictions. Optional work never blocks clearance.
4. Continue accepting authorized attendance and weekly reports after the target until the authorized period ends or the placement closes.
5. Student personally submits the company-issued physical certificate for internal and external placements. No portal upload substitutes for delivery. A scan remains part of the Narrative.
6. Adviser records receipt and certified hours. Automatically accept the certificate at 486 or more BSIS hours. Keep official credit independent.

### Evaluation

7. Automatically unlock the PEF and notify the student at 430 officially credited BSIS hours. Student prints it. Adviser signs physically and marks it signed.
8. Student takes the signed form to the company for physical evaluation and uploads the completed scan. Require the Adviser signature and company score before recording. Return unreadable or incomplete scans for correction.
9. Student can view their own evaluated document and recorded score. Keep protected content out of unrelated accounts, emails and general exports. Only assigned Adviser masterlist and PEF exports may include scores.
10. Adviser may record and directly correct the score out of 100 before the remaining hours are finished. No second evaluation or online questionnaire by default.

### Narrative Report

11. Students prepare the compilation externally. Support PDF preview, download, replacement before submission and immutable submitted versions. Default the configurable limit to 25 MB.
12. Use the [BSIS assembly instructions](bsis-ojt-gap-review.md#preparation-details-to-preserve). Require company ID and monthly DTR scans only in the compilation. Use company-issued DTR or externally student-prepared DTR signed by the company. Any photographs are accepted. Adviser may turn digital pre-check off, leave it optional or require it before binding. Default final submission to mandatory physical softbound and optional digital copy.
13. Let students download selected authorized supporting documents together. Recheck access to each item. Exclude confidential evaluations, reviewer notes and private journal content from automatic inclusion.
14. Preserve submissions, feedback and timestamps. Corrections require explicit resubmission under the versioned review workflow.

### Final clearance

15. Submit and review final documents independently as they arrive. Aggregate approved items into one checklist.
16. Automatically enter the adviser completion queue once all conditions are satisfied. Tell the student that final approval is pending. No student clearance request is required.
17. Require an explicit authorized adviser action separate from Narrative Report approval. Revalidate official hours, carry-over, mandatory documents, evaluation, corrections, exceptions and eligibility in the final transaction.
18. Use the date the Adviser records the submitted final Narrative as official completion date. Preserve the separate confirmation timestamp. Never substitute the last duty date.
19. Show completion on Home with a summary and links to retained records and authorized documents. Notify the student in-app and by email.
20. Show the student their PEF score and completion status. Leave academic grading outside Catalyst.

### History and continuing access

21. Provide a placement history picker for all authorized completed, historical records, with prior company, dates, hours, carry-over and decisions understandable independently.
22. Offer a downloadable Catalyst OJT summary PDF with student and program, placement, adviser, official start and semester end reference, target, approved hours, carry-over and requirement statuses. Label it separately from the company-issued certificate.
23. Completed records are permanently read-only. No reopening or academic edits after confirmation.
24. Block graduation while required OJT is incomplete. Automatically deactivate the account six calendar months after official graduation. Until then, retain limited access after graduation or term closure to records, authorized documents, summaries, account security, support and corrections. Disable ineligible actions. Term closure alone must not interrupt an authorized ongoing placement.

### Completion acceptance checks

- Test student scan upload, correction, own-score access and denial of direct representative submission or access to a different student’s file.
- Accept a Narrative Report before the certificate arrives. Verify that the placement remains unfinished. Queue once when eligible and block stale approval if an hours correction or returned requirement changes eligibility.
- Verify final Narrative recording date, read-only access and denial of all attempts to reopen a completed placement.

## Round 11 — Inbox, notifications, announcements and contextual communication

All 25 decisions are approved. Inbox holds discussions, Notifications reports personal events and Announcements carries broadcasts.

### Inbox

1. Open a full-page Inbox from the header within the student shell. Show a desktop conversation list and selected thread side by side. Use separate list and detail screens on mobile.
2. Require an authorized record for every discussion. Scope applications, interviews and offers to the authorized representative of the company. Scope documents, weekly reports and time corrections to the assigned adviser. Limit external registration, corrections and support to their authorized participants. No unrestricted messaging or global directory.
3. Start or resume a conversation from its record. Reuse threads by record and authorized audience. Separate discussions when confidentiality or permissions differ.
4. Route general OJT questions through Help and requests as inquiry records for the assigned adviser.
5. Provide All, Unread and Closed views, category filters for Applications, My OJT and Support, and search by company, participant, title or record.
6. Default to 4,000 plain-text characters and up to three PDF, JPEG or PNG attachments of 10 MB each. Validate and privately store files. Reauthorize every download. A message attachment never satisfies a formal submission.
7. Allow draft edits only. Preserve sent text, author and time. Correct through follow-ups. Record authorized moderation and privacy redactions.
8. Track unread counts per recipient. Mark displayed messages read for the viewer only. Exclude public read receipts, typing indicators and presence.
9. Show successful sends immediately, refresh open threads periodically and counts on return, and support manual refresh. Preserve failed text and prevent duplicate sends.
10. Retain authorized read-only history for closed records. Require authorized reopening or a new request for further discussion.
11. Recheck access on every request and assignment, ownership or account change. Grant successor advisers only relevant authorized academic history. Remove former access unless independently authorized. Restrict confidential cases separately.

### Notifications

Use the [shared matrix](notification-matrix.md) for both recipients. In this student email table, target reached means official internship hours, distinct from a branch recruitment target.

12. Show the latest five in the header with unread count, All and Unread, mark all read and a link to the full page. Include search, date and category filters, individual and bulk read actions and authorized record links.
13. Use Account, Applications, External internship, Placement, Requirements, Attendance, Weekly reports, Completion, Messages, Announcements and Support consistently across activity, notifications and preferences.
14. Record all events below in-app. Apply the approved email matrix.

| Email behavior | Events |
| --- | --- |
| Required delivery attempt | Interview scheduled or changed, offer received or expiring, application rejection, placement confirmation, external registration decision, document correction, deployment clearance, returned weekly report, target reached, completion, account correction decision, important announcement |
| Optional | Application submission, document approval, weekly report approval, routine announcement |
| Configurable | Authorized conversation reply |
| In-app only | Application under review |

15. Configure Philippine time reminders using the defaults below. Skip obsolete, completed, cancelled and expired tasks. Deduplicate and avoid catch-up bursts for short deadlines.

| Event | Lead times |
| --- | --- |
| Offer expiry | 24 hours and 2 hours |
| Interview | 24 hours and 1 hour |
| Initial or additional requirement | 3 days and 1 day |
| Weekly report | 1 day before an assigned deadline only |
| Final requirement | 7 days, 3 days and 1 day |

16. Add Notification preferences to the account dropdown. Allow optional email settings. Keep essential academic and security communications enabled under school policy.
17. Offer opt-in daily or weekly saved-search digests of new matching internship postings. Deduplicate opportunities. Pause alerts during an ongoing placement and retain criteria.
18. Opening a notification marks only that recipient's item read. Read state never resolves the task. Explain unavailable records. Default to 90 days of notification retention independent of academic, conversation and audit history.
19. Minimize email content and link to authenticated records. Exclude protected documents, message contents, evaluation scores, complaint details and confidential feedback.
20. Commit the business change, authoritative in-app notice and durable email job together. Dispatch after commit, guard against duplicate delivery, retry safely and expose persistent failures to authorized admins. Email outages never reverse the underlying decision.

### Announcements

21. Admin publishes school-wide or within authorized academic audiences. Advisers publish only to assigned scopes. Resolve eligibility by enrollment even before placement. Students read broadcasts. Company Representatives and Company Auditors have no general publishing rights.
22. Provide School and My adviser filters, search, pins, importance, dates, author, audience, attachments, read indicators, scheduled publication, expiry and authorized shareable links. Show up to three relevant announcements on Home.
23. Mark changed announcements Edited. No acknowledgment step, publisher read tracking or acknowledgment reminders. Keep personal unread indicators.
24. Only Adviser announcements offer Ask a question through a linked private inquiry. Admin broadcasts are one-way.
25. Hide scheduled items until publication. Remove expired items from active feeds. Preserve authorized archives under retention policy and recheck access to content and attachments.

### Communication acceptance checks

- Test recipient isolation, reassigned advisers, ownership changes, closed records, confidential cases and unauthorized attachment links.
- Test failed sends, concurrent delivery workers, retries, short deadlines, rescheduling, cancelled tasks and paused digests. No duplicate delivery or premature read state.
- Verify audience changes, scheduled and expired notices, personal unread status without acknowledgment tracking and private replies.

## Round 12 — Placement changes, complaints and academic exceptions

All 26 decisions are approved for the product plan. School policy determines the authorized exceptions, escalation routes and academic limits.

### Requests

1. Track requests centrally in Help and requests with a reference, status, date, responsible office and authorized conversation. Route account and academic corrections to Admin, OJT inquiries to the assigned adviser and exemptions to authorized reviewers.
2. Reuse a request detail layout for context, reason, evidence, progress, messages and available actions. Enforce the specific fields, permissions and decisions for each request type.
3. Allow supplemental information and withdrawal before a final decision where permitted. Preserve submissions and reasons.

### Placement continuity

4. Confirmation closes the option to back out. No cancellation, transfer or termination request is available after confirmation. Exceptional situations go to school staff outside Catalyst. Keep urgent support contacts accessible.
5. Preserve agreement evidence valid at the actual start. Later normal expiry does not interrupt attendance or credit or require resubmission. Check current coverage for new starters.
6. Record ordinary absences in attendance. Only formal school or company restrictions justify holds. Preserve reason, reviewer, dates, prior work and resumption decision. Block held dates and limit sensitive details.

### Confidential concerns

Future release only under [Auditor Q6](company-auditor-portal.md#round-1-decisions). Items 17–20 are earlier proposals. Revisit ownership, routing and confidentiality before implementation.

17. Offer Report a concern in Help and requests, My placement and related recruitment or company records. Use a separate restricted case for safety, harassment, misleading information, duties, scheduling, misconduct and other concerns.
18. Explain access before submission. Limit student access to their complaint and authorized updates. Restrict investigation details to assigned case staff. Advisers receive necessary authorized information and Admin receives authorized oversight only. Company Representatives and other students have no automatic access.
19. Require an authenticated complainant with restricted identity disclosure. Defer anonymous reporting. Do not promise absolute confidentiality.
20. Track Submitted, Under investigation, Resolved and Dismissed. Support clarification, evidence and coordinated protection. Record reasons and share authorized outcomes. Keep internal notes private.
### First-release assistance

21. Show school-configured urgent assistance contacts in Help and requests. Keep these available without a complaint form.

### Academic and account exceptions

22. Term closure preserves ongoing placements, enrollment snapshots, hours and documents. Ensure continuing supervision and explicit cross-term access.
23. Preserve historical enrollment, placement and hours targets across academic changes. Update profile and permissions, transfer pending reviews and notify students. Review material effects explicitly. Preserve the locked target through later semesters.
24. Use semester end as the official academic reference. There is no company internship end date. Continue authorized attendance and weekly submissions after semester end without an extension request or hours reset.
25. Deactivation revokes access immediately and creates an Admin and adviser review task. Preserve the placement and records until independently decided.
26. Allow school-authorized reconsideration linked to the original decision. Require an explanation, applicable new evidence and authorized review. Configure eligible decisions, windows and escalation authority. Prevent duplicate appeals.

### Exception acceptance checks

- Verify withdrawal before confirmation only. After confirmation deny placement exit actions.
- Test hold boundaries, historical corrections, delayed submissions and ordinary MOA expiry.
- Verify that deactivation revokes sessions and term closure preserves ongoing placements.

## Round 13 — Consolidation and delivery decisions

Rounds 1–13 define the approved product direction. The implementation sequence, technical decisions and delivery plan below are approved. The frozen requirements stay unchanged. [student-portal-wbs.md](student-portal-wbs.md) tracks execution.

### Route and screen inventory

Check current routes under `apps/web/src/routes/(student)/student/`. Paths below are relative to `/student` unless marked shared. Use public slugs for records and enforce ownership on reads, writes and downloads. Tabs, filters and selected items use URL state when appropriate. Reuse contextual panels instead of adding sidebar destinations.

| Sidebar destination | Pages | Primary responsibility |
| --- | --- | --- |
| Home | `/`, `/schedule` | Next action, stage tracker, hours, readiness, deadlines, notices and activity |
| Explore internships | `/postings`, `/postings/[posting]`, `/companies/[company]` | Search, matching, split view, full detail and company directory tab |
| Saved | `/saved` | Bookmarks, named searches and digests |
| My applications | `/applications`, `/postings/[posting]/apply`, `/applications/[application]`, `/offers/[offer]`, `/offers/compare` | Draft wizard, timeline, interview actions, offer decisions and consequences |
| External internship | `/external`, `/external/new`, `/external/[request]` | Search, draft, reviews, revisions, confirmation and history |
| My placement | `/placement` | Current terms, deployment and placement-specific request links |
| Requirements | `/requirements`, `/requirements/[requirement]` | Stage tabs, file preview, submission, versions, feedback and completion checklist |
| Daily journal | `/journal` | Date picker, private editor and selected copy |
| Time records | `/time-records` | Weekly grid, day editor and corrections |
| Weekly reports | `/war`, `/war/[week]` | Preparation, generation, evidence, revisions and decisions |
| OJT records | `/records`, `/records/[placement]` | Hours, carry-over, completion, prior placements and summary export |
| Forms and templates | `/templates` | Applicable versions, restrictions and secure downloads |
| Announcements | `/announcements`, `/announcements/[announcement]` | Active and archived notices and private inquiries |
| Help and requests | `/requests`, `/requests/new`, `/requests/[request]` | Request selection, tracking and reconsideration |

| Other entry | Pages |
| --- | --- |
| First session | `/onboarding` without the sidebar. Reuse shared login, recovery and policy pages. |
| Header | `/inbox`, `/inbox/[thread]`, `/notifications` |
| Account | `/profile`, `/documents`, `/security`, `/notification-preferences`. Reuse shared privacy, terms and sign-out routes. |
| Protected files | Retain authorized file and template link conventions in the student server bridge. Recheck the owning record for every preview, export and download. |

### Lifecycle and implementation boundaries

- Keep eligibility, recruitment, deployment, document review and completion facts separate. Derive Home and action permissions from the same server decisions. A failed lookup cannot unlock an action.
- Internal and external confirmation share one transaction rule. Check eligibility, company status and competing records. Create one placement with snapshots, close competitors, audit and enqueue notices together. Recruitment targets never block a valid acceptance.
- Confirmed → awaiting notarized MOA → recording enabled → pending completion review → completed. Track initial requirements and credit eligibility independently. Preserve returns and formal holds.
- Use the student route guard and policy gate. Resolve the actor for every server operation. Keep routes thin, student presentation state in `lib/features/student`, shared UI in the design system and authorization in the owning Effect use case. Use Effect Schema, public facades, scoped transactions, safe errors and browser-safe imports.
- [ADR 0002](../adr/0002-six-layer-slices.md) records server loads and named form actions as the portal transport. New student work follows that convention. Remote functions stay limited to the two existing modules. No repository-wide migration is needed.
- Compare the existing Prisma schema and migration chain against each use case. Reuse existing records where viable. Add incremental migrations for missing history, partial drafts, access constraints and credit provenance. Rehearse on disposable data. Preserve prior decisions without inventing missing signatures, review evidence or dates.

### Cross-role work and dependencies

| Delivery step | Core and persistence work | Required counterpart |
| --- | --- | --- |
| 2. Entry | Identity, students, reporting, documents and notifications. Policy version pairing, editable profile, skills, private file versions, correction requests, permission checks and durable delivery. | Admin correction decisions and policy settings, and school announcement publishing |
| 3. Recruitment | Internships, organizations and applications. Branch intake, saved criteria, drafts, interview history, consent, offer expiry and confirmation shared with step 4. | Company Representative review, scheduling, offers and messages. Company Auditor handles exceptional takedowns. Verified representatives publish directly. |
| 4. External | Organizations, verification and placements. Separate incomplete requests, review revisions, company matching and explicit confirmation. | Company Auditor verification, adviser evidence review and shared confirmation checks |
| 5. Deployment | Placements, academics and documents. Scoped requirement versions, per-file reviews, controlled clearances, holds and date enforcement. | Adviser queue, templates, waiver and extension decisions, formal hold review. Exclude the existing Admin termination action. |
| 6. Work | Placements and documents. Journal isolation, durable intervals, signed report versions, corrections, verified credit and Ledger. | Adviser day feedback, weekly approval, overtime and corrections. |
| 7. Completion | Placements, documents and reporting. Independent evidence, confidential evaluation access, queue, official date and historical exports. | Student delivers the company certificate physically. Adviser records receipt and approves completion. Admin sees aggregate counts only. |

Build communication, permissions and exceptions alongside their owning records. Keep formal hold review and Adviser support available independently of the deferred complaint feature. Never release either confirmation path before both enforce the single-placement invariant.

### Prototype and collaboration

1. Review a clickable desktop slice with synthetic data. Link Home, both ways to obtain a placement, a returned requirement, active time entry, report review and completion. Include a state switcher for review only.
2. Complete desktop coverage of onboarding, discovery, offers, requests, communication, holds and prior records. Review mobile equivalents, keyboard navigation, long content, errors and empty states before production integration.
3. The main thread owns all design, thinking, integration review and orchestration, including shared contracts, migrations, permissions and lifecycle invariants. Only Pi agents implement, taking separate slices for student presentation, the relevant core workflow and cross-role verification. Coordinate shared files explicitly and integrate one tested handoff at a time. Track execution in [student-portal-wbs.md](student-portal-wbs.md).
4. Verify each step with real database integration tests, focused component tests and relevant local browser specs against the guarded test database. Run repository checks. Validate concurrent decisions, inaccessible records, upload failures and retry behavior. Use synthetic data until institutional safeguards are confirmed.

### Round 13 decisions

| ID | Decision |
| --- | --- |
| 1 | Use the route inventory and build the clickable desktop journey first, then complete desktop and mobile review before production integration. |
| 2 | Deliver by verified student and reviewer handoff, with shared confirmation and exception controls before real use. |
| 3 | Use server loads and named actions for the student portal and document the ADR change before implementation. |
| 4 | Keep the confirmed placement through completion. No replacement application or transfer workflow. |
| 5 | Preserve submissions and reviews for work inside authorized dates during holds or after ending. Split partial weeks at boundaries and require review of disputed intervals. |
| 6 | Recheck affected credit and completion after approved corrections. Preserve time history. |
| 7 | Defer complaint routing and reviewer access decisions to a future release. |
| 8 | Restrict only decisions dependent on disputed account or academic facts. Block affected submissions and confirmations while allowing browsing, drafts and unrelated work. |
| 9 | Keep a separate school sign-off list for production. Confirm evidence and signature rules, hours and exceptions, authority and escalation, confidential evaluation channels, privacy documents, minors, retention, contacts and secure file handling. |

## Evidence and decisions

The comparison below records the original planning baseline. Use the [current gap tracker](student-portal-open-gaps.md) and the source tree to verify implementation today.

Line references point to [Functional Requirements v6](../requirements/Catalyst-Functional-Requirements-v6.md). Source links point to the working tree.

| Area | Written requirement | Current behavior | Decision |
| --- | --- | --- | --- |
| Entry and account, 7–94, 429–452, 784–815 | Current policies, editable personal profile, protected school data | Terms gate exists. The policy repository checks pending terms and records the current privacy version. Student self-service pages are missing. | Verify the exact policy versions shown. Apply the approved Round 3 onboarding and correction rules. Route protected changes to Admin. |
| Home, 337–403 | Distinguish confirmation, deployment and completion | The earlier home summary could substitute confirmation for the official start date. | Use automatic clearance and official start facts. Show a retry when a read fails. Never infer permission to start. |
| Discovery, 9–19, 521–529 | Browse all available internship postings and save live searches | Student queries require enrollment. Search covers title, company and location. The schema has bookmarks and searches. | Apply Round 5 visibility, ranking and search decisions to list and detail reads. |
| Recruitment, 521–536 | Browse all available postings, rank matches separately, preserve attempts and offers | Applying requires both a résumé and an endorsement file. Some offer outcomes share a summary status. | Replace the fixed endorsement check with the approved school policy. Keep offer history visible. Show eligibility separately from ranking. Warn about competing applications before confirming. |
| Interviews and offers, 337–350, 521–536, 547 and glossary | Keep distinct offer outcomes and close competing paths | Scheduling is audit-only. Declined and expired map to shortlisted, closed maps to withdrawn. Recheck external request closure and notification privacy under concurrent confirmation. | Apply Round 6 interview persistence, history, expiry and atomic confirmation rules. |
| Outside company, 351–366, 537–552 | Verify the host and acceptance evidence before student confirmation | The outside folder path creates a company, request and placement together. It sets company review to not required. | Reuse verified companies. Keep a pending request separate through review and explicit confirmation. Converge on one initial folder after confirmation. |
| Documents, 564–573 | Version requirements by scope and stage | The folder expects acceptance, MOA and SCR. Returned folders can be resubmitted. | Apply the updated five-item folder and track physical receipt per item. Preserve file versions and decisions. Submit complete revisions and review only changed or affected documents. |
| Hours, 574–584 | Approve time records and count authorized carry-over once | Weekly draft saves can overwrite notes and lose split shifts on reload. Signed reports can lack time rows. Carry-over display varies across reads. | Enter time once, derive the weekly report, retain signed evidence and show pending and approved totals separately. Keep journals private. |
| Completion, 397–403, 585–592 | Mandatory documents and adviser approval after required hours | Narrative acceptance can complete the placement. The hours gate controls access to the evaluation form. | Review the three final items independently, queue eligible placements automatically and require explicit adviser completion with an official date. |
| Communication, 585–639 | Scoped messages, announcements and notifications | Thread tables exist. Some notices and section announcements work. The personal Inbox, attachment flows and automatic delivery need implementation. | Build authorized record threads and reliable delivery with each handoff. |
| Exceptions, 386–395, 489–518, 561, 699 | Adviser decisions and formal holds | Admin can end active placements directly. Request and complaint tables exist without the full decision workflow. | Apply Round 12 permissions, history and credit controls to both paths. |

### Source checkpoints

- [External request schema](../../packages/db/prisma/schema/placements.prisma), [folder instructions](../../apps/web/src/lib/ojt/clearance.ts) and [clearance rules](../../packages/core/src/modules/placements/domain/lcc-workflow.ts)
- [Posting visibility](../../packages/core/src/modules/internships/persistence/prisma-internships-repository.ts), [posting schema](../../packages/db/prisma/schema/postings.prisma) and [application rules](../../packages/core/src/modules/applications/domain/application-policy.ts)

- [Navigation](../../apps/web/src/lib/navigation/work-nav.ts), [current home](../../apps/web/src/routes/(student)/student/+page.svelte) and [home guidance](../../apps/web/src/lib/ojt/student-home.ts)
- [Student server bridge](../../apps/web/src/lib/server/ojt/student.server.ts) and [placement reads](../../packages/core/src/modules/placements/persistence/prisma-placement-reads-repository.ts)
- [Placement workflow](../../packages/core/src/modules/placements/persistence/prisma-placement-workflow-repository.ts) and [application persistence](../../packages/core/src/modules/applications/persistence/prisma-applications-repository.ts)
- [Policy acceptance](../../packages/core/src/modules/identity/persistence/prisma-terms-repository.ts), [non-functional requirements](../requirements/Catalyst-Non-Functional-Requirements-v2.md) and [glossary](../requirements/GLOSSARY.md)

## Delivery order

| Step | Student outcome | Acceptance check |
| --- | --- | --- |
| 1. Visual review | See a common desktop layout for a new student, a student waiting for clearance and an active intern. Include competing tasks and completed or interrupted placements. Then review mobile layouts. | Both entry paths are easy to find. Each state explains the next action, who acts and any blocker. |
| 2. Entry and home | Sign in, review policies, resume onboarding, edit profile, manage documents, check readiness and request account corrections. | Students see only their records. A failed read never appears as an empty state. No dead navigation links ship. |
| 3. Recruitment | Browse postings and verified companies, search, filter, sort, save searches, bookmark, draft and submit applications, manage interviews, withdraw, reapply, compare and answer offers. | Test both endorsement settings and preserve submitted files. An expired or competing offer cannot create a second placement. Students can still read their history. |
| 4. Outside placement | Find or propose a company, submit evidence, follow both reviews, correct, withdraw or confirm. | Test both confirmation orders against an open internal offer. Preserve review history and reuse qualifying evidence. |
| 5. Deployment | Download templates, save a folder draft, submit, revise and see automatic clearance and start date. | Verify targeted corrections, retained approvals and future-dated clearance. Block premature time entry on the server. |
| 6. Daily and weekly work | Keep optional private notes, enter attendance, submit the Ledger and signed weekly reports, correct returns and track progress. | Check overlap, dates, limits, duplicate uploads, returned weeks and carry-over. Only authorized approved minutes count. |
| 7. Completion and history | Submit final evidence, track review, see completion date and view historical records. | Verify independent document approvals, automatic queue entry, explicit completion approval, confidential evaluation access and historical summaries. |
| 8. Full journey verification | Exercise both paths through completion. | Verify coverage at start, holds, resumption and single-use credit. |

Build announcements, notifications, record-specific conversations and relevant exception actions with the step that creates each record. Include the smallest necessary reviewer action whenever a student would otherwise be stranded. Verify each handoff before declaring a step complete.

## Review and release checks

1. Before each step, compare the relevant requirements with current services, permissions, data and tests. Resolve any policy differences before implementing dependent behavior.
2. Review the desktop layout with realistic data, then check mobile, keyboard use, focus, errors, empty states, slow requests and resubmission.
3. Use public module facades, server-side authorization and Effect use cases. Test ownership, transitions and concurrency against the integration database. Exercise changed browser journeys through the real transport.
4. Check private downloads, version history, consent and notification recipients. Confirm institutional policy text, retention and scanning safeguards before using real student data.
5. Record accepted decisions here. Keep unresolved items visible and run the repository checks for implementation changes.

## Round 8 handoff

Follow [Adviser review decisions](ojt-adviser-portal.md#round-8-decisions). Receive week-specific returns and section-level Narrative feedback. A changed WAR needs new signatures. A clearer copy alone does not. Physical softbound receipt and approval can be recorded together. Check all mandatory evidence before final confirmation.

## Cross-role handoffs

Use personal Account email. A representative vacancy cancels scheduled interviews without rejecting applications. The successor can reschedule. Verified Week 1 establishes deployment independently of full credit clearance. Before completion keep previously unlocked milestones, signatures, scans and evaluation scores after WAR corrections. Recompute progress and require sufficient current credit for completion. Preserve ordinary account corrections and policy pages. Exclude dedicated privacy request actions.
