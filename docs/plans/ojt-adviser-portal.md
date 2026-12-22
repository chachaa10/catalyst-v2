# OJT Adviser portal

Use the [cross-role specification](../specification/SYSTEM_OVERVIEW.md) for shared behavior. [Audit D1–D22](../specification/DECISION_REGISTER.md) supersede conflicting interview answers.

First-release plan • Adviser interview complete through Q116, including the [BSIS baseline](bsis-ojt-cross-role-draft.md). See the [implementation plan](ojt-adviser-portal-wbs.md) and [gap tracker](ojt-adviser-portal-open-gaps.md). Implementation remains pending.

## Established boundaries

- Under [Admin Q20](admin-portal.md#round-3-academic-setup), the assigned Adviser configures the program PEF eligibility threshold and maximum credited hours (430 and 500 respectively for BSIS). Admin sets required hours (486 for BSIS). Preserve the existing justified pre-lock override.

- Admin grants one Adviser responsibility for a program and term. Require both identifiers. Include current and future sections. Section filters never grant authority. Recheck access to lists, files, counts, messages, exports and decisions.
- Preserve enrollment and decision history. Revocation removes access immediately unless another valid grant independently covers the record. Historical and cross-term access need explicit authority. Term closure alone never ends an internship.
- Students may apply internally or register an external host without a representative account. The Company Auditor verifies the organization when needed. The Adviser checks supervision and acceptance evidence. The student confirms. Representatives never gain access to external placements.
- The Adviser manages MOA coverage, validity and renewal. The Auditor sees authorized status only. Separate notarized MOA recording access from full initial clearance for credit. Preserve the locked target.
- Keep journals private. Review structured time with signed WARs. Give day-specific feedback. Separate pending overtime from regular credit. Count carry-over once. Ledger and DTR never generate credit.
- Preserve confirmed placements through completion. Only formal school or company restrictions warrant a temporary hold. Critical incidents and performance remediation are handled outside Catalyst.
- Review PEF evidence at the program milestone and certificate and Narrative evidence at the hours target. Show students their own evaluation and score. Require explicit completion and date.
- Scope announcements, inquiries, documents and reports to authorized recipients. The school must confirm policy-sensitive defaults before production.

## Round 1 decisions

- Q1 revised by Audit D2.1. One Adviser may cover multiple programs. Block concurrent owners and section-specific overrides.
- Q2 A. One student has one responsible OJT Adviser per term. Prevent competing decision owners.
- Q3 A. Before placement, show name, student ID, program, year, section, official contact information, target hours, search stage, application, interview and offer counts, external registration status and missing requirements. Exclude employer and position details from recruitment monitoring, individual applications, saved postings, private messages, résumés and journal entries. Authorized external review uses its own evidence.
- Q4. If the Adviser is missing, notify Admin. Otherwise eligible students can browse, apply, attend interviews, accept valid offers, submit external requests and upload initial requirements. Queue academic decisions and block deployment until assignment and clearance. External confirmation still requires academic approval.
- Q5. On reassignment, transfer responsibility, pending documents, weekly reports, requests and necessary academic history. Keep prior decisions, credits, reviewers and timestamps. Revoke the former assignment, notify affected students and both incoming and outgoing Advisers and require no resubmission.
- Q6 A. Automatically retain the original Adviser for an unfinished placement after term closure until completion or authorized reassignment. Keep the placement, credits and evidence intact. Limit continuing access to that placement. Record the continuation for audit without requiring manual term renewal.
- Q7 C, revised by Q29–31. Admin sets the default. An assigned Adviser may justify a program-wide change before the semester lock.
- Q8 revised by Q107. Prioritize pending decisions and student follow-up. Link operational counts directly to filtered work. Provide a dedicated Students roster.

## Round 2 decisions

### Responsibility and hours

- Q9 revised by Audit D8. Require sections on every new enrollment. Route incomplete legacy records to Admin for correction. Never assign students directly.
- Q10 A. The original Adviser retains the unfinished placement after the student enrolls in a new section. The new program or term Adviser cannot modify or approve work for that placement unless Admin explicitly reassigns it.
- Q11 D. Apply justified pre-lock overrides to the whole program and preserve the original Admin default. Validate PEF threshold ≤ target ≤ applicable ceiling. Lock all three values before semester start.
- Q12 B superseded by Q29–31. No post-lock changes or individual hour exceptions.

### Navigation and monitoring

- Q13. Use collapsible groups. Keep Dashboard and Settings accessible outside the groups.

| Group | Pages |
| --- | --- |
| Academic | Students, Placements (including external reviews), MOA Records |
| Review | Requirements (physical and digital), Weekly Reports & Overtime, Evaluations, Completion |
| Resources | Forms & Templates, Announcements |
| Communication | Messages |
| Reporting | Reports |

- Q14 B+C. Require a section context before showing dashboard data. Ask on the first visit. Restore the last selected section only while authorized. Otherwise clear that choice and request a new selection. Support academic year, semester, program, section and placement status filters.
- Q15 revised by Q113. Show student name, section, authorized company, stage and progress. Before placement follow Q3. Use Overview, Placement, Requirements, Attendance & WAR, Overtime, Evaluation and Completion tabs as applicable. Open authorized messages and history within the relevant record.
- Q16 B. Limit attention flags to overdue requirements and critical issues. Keep ordinary pending reviews in work queues. No automatic penalties. Allow authorized follow-up.

## Round 3 decisions

### Program hours and continuity

- Q17 revised by Audit D2.1. Only the assigned program Adviser can justify a program-wide override for that term.
- Q18 C and Q19 B superseded by Q29–31. Set the applicable target before the semester starts. Never propagate changes to students already locked into a target.
- Q20. Preview the program, applicable scope, old and new hours, section and student counts and required reason. Count affected students once. Show aggregate counts for other sections. Confirm explicitly, reject stale updates, preserve history and notify Admin, affected Advisers and affected students.
- Q21 B. The Adviser selects the original academic year, semester and section to find continuing students. Keep the original internship and credit history across terms. Only authorized continuing placements remain visible after ordinary access ends. Semester end is not an internship deadline.
- Local example to confirm with LCC. A fourth-year BSIS student may have one first-semester OJT course with a 486-hour target. Do not hard-code the number or reset progress by semester. Semester end is an academic reference date.

### Dashboard and follow-up

- Q22. Critical items include hold needing action and unfinished hours at semester end requiring follow-up, without blocking continuation. Flag overdue mandatory documents and weekly reports. Keep regular reviews in the queue. Show no placement and low progress as information only. Do not alert on recruitment inactivity.
- Q23 revised by Q112. Show five section counts for total students, without placement, preparing requirements, ongoing internship and completed. Link each to its filtered roster. Show pending external reviews, MOA reviews, initial requirements, WAR checking, overtime authorizations, PEF recording and completion reviews. Each links to the corresponding filtered queue.
- Q23 revised by Q107. Use the roster and review queues for detail. Omit the separate analytics overview and trend charts.
- Q24. Support announcements, requirement assignment, template distribution and scoped exports. Review each placement and completion individually. Verify selected weeks together within one student record.
- Q25. Search by name, student ID and authorized company. Filter by academic year, semester, program, section, placement status, source, company, clearance, compliance, required hours, progress, overdue items and completion. Support sorting, pagination, reset and return to the prior filtered view.
- Q26. Display pending hours separately from official progress. With 320 credited and 40 pending against 486 required, show 166 remaining and 65.84% progress. Cap displayed progress at 100%.
- Q27 D and Q28 C. Provide automatic, individual and bulk reminders with editable templates. Deduplicate delivery. Use contextual conversations and official decisions. Omit private Adviser monitoring notes.

## Round 4 decisions

### Locked hours and semester continuity

- Q29–31. Finalize program hours before the OJT semester begins. Apply any pre-lock changes only to the relevant current academic year. Use the locked course target for every student in that group, including later confirmations. No individual exceptions or mid-semester edits. Preserve earlier cohorts, continuing placements, credited time and completed records. Keep Q20 preview, justification, notifications and conflict checks for pre-lock updates.
- Q32. Most LCC programs schedule OJT in the first semester. Use the enrolled semester's official end as the academic reference date. There is no company internship end date. Continue unfinished work into later semesters without an extension request, new placement or hours reset. Preserve the original Adviser and section. Clearance, holds, coverage at start and completion still apply.

### Student choice and review

- Q33. Omit Internship Opportunities from Adviser navigation.
- Q34 A and Q37–39. Students choose their internships. Do not add pre-application or pre-acceptance approval. Omit program-fit scoring and review. Unrelated duties never justify rejection, forced changes or cancellation on either path. Keep deployment clearance and evidence checks.
- Q35. In one external review workspace, preview evidence and check host verification, position and duties as submitted, workplace, schedule, proof of acceptance, proposed start and locked hours. Q32 and Q37–39 remove the proposed company end date and relevance test. The Auditor verifies the host. The student confirms after approval.
- Q36 C. A request conversation lets the student and assigned Adviser exchange questions on that specific external request. Request revision identifies a field or document that the student must correct. A message alone never changes review status.
- Q40. List internal and external placements together. Show student, company, source, official start, progress and status. Filter by source, company, deployment, progress, start, semester end, pending requirements, holds and completion.

## Round 5 decisions

### School and company agreement

- Q41 A. One institutional MOA can cover multiple students. Check the actual coverage and validity for each placement. Keep the agreement separate from personal evidence.
- Q42 revised by BSIS D4–D6. Present the blank school terms first. Review a proposed revision or company template before proceeding. Advise an alternative host if unresolved. Never automatically cancel or accept a draft. Link a valid shared agreement after confirming coverage.
- Q43. Obtain authorized school and company signatures and notarization. Confirm the signed, notarized agreement through the applicable submission mode or linked coverage. Retain the physical original for school submission when required. No electronic signing in this release.

### Initial requirements

Q44 replaces the previous three-document checklist. Include the applicable institutional MOA in the five-item folder. Confirm coverage for each student. The résumé and endorsement letter are for company applications.

| Student evidence | Preparation |
| --- | --- |
| Acceptance Form | Company-signed form |
| Memorandum of Agreement (MOA) | School and company signatures, notarized, short bond paper |
| Statement of Co-Responsibility (SCR) | Signed and notarized, short bond paper |
| Valid IDs | Photocopy of one valid ID for the student and one for a parent or guardian, together on one sheet of short bond paper, one upload |
| Certificate of Matriculation (COM) | Photocopy for fourth year, first semester, on short bond paper |

Paper instructions describe physical copies. Keep all IDs, SCR and COM private to the student and authorized school reviewers.

### Requirements and templates

- Q45 A. Apply Adviser-created requirements to all assigned sections. No individual or selected-section targeting. Show affected sections before publishing. Dashboard filters do not narrow distribution.
- Q46. Configure name, instructions, stage, mandatory or optional status, deadline, accepted formats, size limit, optional template and whether the requirement blocks deployment or completion. Derive the audience from assignments. Support before deployment, during internship and completion.
- Q47 D and Q48 D. Allow fixed dates, milestone-relative deadlines or no deadline. Default to flexible submission and mark late work. Support strict deadlines with authorized exceptions. Document deadlines do not end an internship.
- Q49. Maintain a library grouped by stage. Allow upload, preview, download, assignment, versioned updates and archival. Preserve the template and evidence versions used in past submissions.

## Round 6 decisions

### Institutional MOA coverage

- Q50 C and Q51 D. Show existing agreements for the host. The Adviser checks program, workplace and actual validity terms for each student. Support agreements without a fixed expiration when the signed terms allow it.
- Q52 and Q53 A. All authorized Advisers can consult a shared directory. Record company, agreement reference, covered programs and locations, institution-wide coverage where applicable, effective date, expiration terms, signed PDF, notarization, reviewer, status and optional remarks. Directory access never expands access to student records.
- Q54 revised. Review company terms before proceeding. Suggest alternatives before confirmation if unresolved. After confirmation refer unresolved cases to the school outside Catalyst.
- Q55 A. Make the blank school MOA template available to students from account activation.

### Submission and deployment

- Q56–58 revised by D7.1. Set physical only, digital only, both or either per item. Check the five-item folder, reuse covered MOA evidence and keep both ID copies together. Require uploads only where applicable.
- Q58 B. Track physical receipt independently for each item alongside digital review. The Adviser records receipt without a second upload.
- Q59 and Q60. Use Approve and Request revision for routine reviews. Allow Reject or Waive only where school policy permits, with justification. Retain every unchanged approval on resubmission.
- Q61–62 revised by BSIS D8.1 and D40.1. Confirm the proposed schedule and applicable notarized MOA independently of the full folder. Allow attendance and signed WARs on eligible placements. Establish official start from the verified first valid Week 1 duty date. Automatically release eligible credit only after all mandatory initial checks pass.
- Announce consultation times by section. Keep consultation separate from company duty schedules. Signatory details stay on forms. No supervisor registration or change workflow.

## Interview coverage

1. Assignments, access, continuity, hours ownership and home priorities.
2. Roster, student detail, pre-placement follow-up, placement monitoring and external review.
3. Agreements, scoped requirements, template versions, deadlines, exemptions, conflicting rules and deployment clearance.
4. Attendance, signed weekly evidence, excess hours, corrections, late work and credit reconciliation.
5. Formal holds, resumption and requirement deadline extensions.
6. Completion evidence, confidentiality, outcomes, completion dates, archived records and corrections.
7. Announcements, contextual messages, reminders, reports, exports, profile, security and accessibility.
8. Cross-role walkthroughs, failure recovery, acceptance criteria and final confirmation.

## Source map

The six historical Markdown files inform this plan. Apply the [current glossary](../../GLOSSARY.md), [decision register](superseded-requirements.md), [Student plan](student-portal.md), [Representative plan](employer-portal.md), [Auditor plan](company-auditor-portal.md) and [handoffs](cross-portal-workflows.md) when later decisions supersede older language.

| Source | Review coverage |
| --- | --- |
| [Functional requirements](../requirements/Catalyst-Functional-Requirements-v6.md#adviser) | Adviser duties, Admin assignments, placement paths, eligibility, communication and audit |
| [Non-functional requirements](../requirements/Catalyst-Non-Functional-Requirements-v2.md) | Proposed access, reliability, file, job, performance and test targets |
| [Historical glossary](../requirements/GLOSSARY.md) | Assignment scope, enrollment, supervision and record terminology |
| [Schema audit](../requirements/schema-audit.md) | Historical relationships, queues, credit and version history |
| [Archived stale privacy notice](../requirements/Catalyst-Data-Privacy-Notice.md) | Authorized recipients, evidence access, retention and rights requests |
| [Archived stale terms](../requirements/Catalyst-Terms-and-Conditions.md) | Academic authority, evidence accuracy, acknowledgment and school procedures |

## BSIS Adviser workflow

Apply the [cross-role baseline](bsis-ojt-cross-role-draft.md) and [form instructions](bsis-ojt-gap-review.md#preparation-details-to-preserve) across both placement paths.

- Target manual announcements to all assigned students, sections, individuals or predefined progress groups. Keep voluntary checking available. The system handles PEF eligibility automatically.
- Review accumulated Sunday–Saturday WARs by student. Compare signed evidence and intervals. Verify valid weeks independently. Flag missing rest and resolve disputed hours. Preserve prior evidence on corrections.
- Review the student-written company-signed letter once per coverage period or placement. Confirm dates and limits. Verify regular time independently. Release covered verified overtime once, including earlier covered work. Denial preserves actuals.
- At 430 official hours, sign and mark the printed PEF. Return defective scans. After student upload of the evaluated scan with score and signature, record or directly correct the score out of 100. Show it to the student. No academic grade calculation.
- At 486 official hours apply the physical certificate rule below. Check the Narrative appendices including mandatory company ID and monthly DTR. Offer configurable pre-check before binding. Default to physical softbound required and digital optional. Confirm completion using the mandatory checklist.

## Policy limits

Before completion recalculate corrected WAR totals. Preserve unlocked steps, signed documents and evaluation results even below a milestone. Block completion until all conditions hold again. See the [remaining policy backlog](bsis-ojt-cross-role-draft.md#policy-backlog). Completed records stay closed.

## Round 7 decisions

- Q63–67 and Q73. Q63 withdrawn. Confirmed placements have no cancellation, early termination or transfer actions for any role. Defer termination to a future release. Handle exceptional incidents and the company’s performance improvement period outside Catalyst. No countdown, violation case or automatic action.
- Q68 C. Use attendance records for ordinary absence. A formal school or company restriction may temporarily block attendance while retaining the placement and prior credit.
- Q69. Verify the applicable notarized MOA at the actual start. Keep that evidence for the continuing student even after normal expiry. No new submission, hold or credit interruption for that reason. Require valid coverage for new starts.
- Q70–71. Exclude company suspension, reinstatement and transfer requests. Preserve ordinary host verification and individual posting review.
- Q72 and Q74–77 describe [future cases](bsis-ojt-cross-role-draft.md#future-multiple-host-cases). They create no first-release workflow.

## Round 8 decisions

- Q78–80. Review accumulated WARs in one student workspace. Show structured records beside the signed scan on desktop and switch views on mobile. Verify selected valid weeks together and return only discrepant reports. Never override a mismatched printed total.
- Q81–83. Before completion the student can message about the specific WAR. Adviser reopens it directly. Preserve versions and recalculate credit without double counting. Require a new signature for changed dates, hours or accomplishments. Allow a better scan of unchanged content. Accept late reports and flag only after an explicit deadline.
- Q84. Enable Mark as Completed only when official credit meets the target, initial items, applicable WARs and Ledger are approved, PEF score is recorded, certificate is satisfied, Narrative is approved and applicable physical receipt is recorded.
- Q85–86. On either pathway the company issues the certificate and the student personally delivers it. Adviser records physical receipt and certified hours. Automatically satisfy this item at or above 486 certified BSIS hours. Exact matching is unnecessary. Never substitute certified hours for official credit.
- Q87–88. Give pre-check feedback by section with optional general comments. For a valid softbound use one Receive and approve action. Otherwise request revision.
- Q89–90. Use the date the Adviser records the submitted final Narrative as the official completion date. Keep the final confirmation timestamp separate. A draft or returned submission cannot set the date. Once confirmed, completed records are permanently read-only. No reopening or score edits after completion.

## Round 9 decisions

### Announcements and messages

- Q91–94. When official credit first reaches 430, Catalyst unlocks the BSIS PEF and notifies the student automatically. No Adviser publication or recipient preview step. Scheduled announcements resolve eligible recipients at publication. Mark published edits Edited. Omit acknowledgment requests, tracking and reminders.
- Q95. Allow PDF, Word, Excel, images, existing authorized templates and external links. Recheck protected attachments on download.
- Q96–99. One filtered inbox for authorized conversations. Adviser may respond to an existing submission, inquiry or concern. No unsolicited student outreach, direct Adviser–Company Representative chat or group chat. Keep the announcement question link private.
- Q100–101. Group notifications by activity type and link to the underlying work. Let Advisers configure email preferences with important events on by default.

### Reports

Q102–108. Use one report workspace and the ten views below. No analytics overview, scheduled generation or scheduled report emails. Generate manually in Excel, PDF or CSV. Choose only authorized columns. Filter where applicable by academic year, semester, program, section, company, placement status, requirement status, completion status, date range and student search. Recheck active assignments at export.

| View | Contents |
|---|---|
| Student masterlist | Student, section, company, target, credited and remaining hours, PEF score and status. Include consolidated Excel export. |
| Placements | Students with or without placements |
| Requirements | Complete and missing items |
| Hours | Rendered, verified, pending, credited and remaining |
| WAR | Submitted, verified and missing weeks |
| Overtime | Pending and authorized time |
| PEF | Eligibility, evaluation status and score |
| Completion | Ongoing and completed students |
| Company distribution | Assigned students grouped by host |
| MOA | Applicable agreements and coverage at start |

Only the assigned Adviser can export PEF scores in the PEF report and masterlist. Never bundle private evidence with reports.

## Round 10 decisions

- Q109. Advisers edit their profile photo and contact number. Admin manages full name, Account email (personal or institutional), employee ID, program assignments and inherited sections, academic year and semester. Selecting a reporting period does not change an assignment.
- Q110. Settings covers profile, password, two-factor authentication (2FA), notification preferences, active sessions, session revocation and sign-out. Follow [SEC-03](../requirements/Catalyst-Non-Functional-Requirements-v2.md) for required Adviser email OTP from first login in production. Reauthenticate and verify sensitive changes. Routine email preferences cannot disable authentication. Keep academic settings in their owning modules.
- Q111–113. Use the [navigation and student tabs](#navigation-and-monitoring) and Q112 dashboard above. Keep Weekly Reports & Overtime together in the sidebar with separate filtered work queues. Retain separate Evaluation and Completion pages.
- Q114–115. Select academic year and semester within existing pages. Recheck access when switching. Preserve authorized unfinished work with its responsible Adviser across semesters. Completed records are read-only. Show history within documents, WARs and student records. Retain audit events internally. No separate Archive or Activity History page.
- Q116. Exclude supervisor and parent portals, placement cancellation, termination, transfer, company suspension and reinstatement, complaints, group chat, direct Adviser–Representative messages, electronic signatures, online evaluation questionnaires, academic grade computation, automatic Narrative generation, appointments, announcement acknowledgment, scheduled reports, extra analytics dashboards and reopening completed internships.

## Shared milestone and delivery rules

Use the [academic lifecycle](../specification/WORKFLOW_LIFECYCLES.md#academic-milestones) for deployment. Verify Week 1 even when other initial items still hold credit. For announcements, offer a private linked question, require email attempts for important notices and allow optional email for normal notices. Follow [delivery rules](../specification/NOTIFICATION_RULES.md).
