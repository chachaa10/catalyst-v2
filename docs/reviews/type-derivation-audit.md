# Type derivation audit

Date: 2027-01-01
Branch: refactor/derive-existing-types

## Purpose

This audit lists places where a type is redefined instead of derived from an existing type. Derivation means extends, Pick, Omit, Partial, mapped types, or a re-export. Each entry states the source of truth and the suggested derivation.

The goal is one definition per concept. Types that only look alike but mean different things stay separate.

## Status

| Area | Status |
| --- | --- |
| Web copies of core public types | completed |
| Web action result and failure shapes | completed |
| Core derivable view types | completed |
| Core cross-file duplicates | completed |
| Admin presentation duplicates | completed |

## 1. Web feature types copying core public view types

These types already exist in the core public facades. Replace the web copy with an import, alias, or re-export.

### Student requirements

File: apps/web/src/lib/features/student/requirements/types.ts

The file re-declares the core requirement view types. RequirementHoursView and RequirementDetailView already drifted from core. Re-export the core types instead.

### Student communication

File: apps/web/src/lib/features/student/communication/types.ts

- Inbox*Data types duplicate Inbox*View in notifications inbox-types.ts.
- StudentNoticeItemView duplicates the core student notice view.
- InboxViewKey and InboxCategoryKey duplicate core unions.
- InboxSendSuccess duplicates InboxSendSuccessPayload in action-payload.ts.

### Student placement

File: apps/web/src/lib/features/student/placement/types.ts

Placement view types duplicate core records-placement-view.ts and ojt-records-view.ts. PlacementHoursView duplicates OjtHoursSummary.

File: apps/web/src/lib/features/student/placement/schedule-types.ts

SchedulePageItem duplicates core ScheduleItem.

### Student work

- time/types.ts duplicates time record views and server consequences.
- journal/types.ts duplicates JournalEntryRow, JournalPlacementView, and JournalSaveConsequence.
- war/types.ts duplicates WarSaveConsequence and WarSubmitConsequence.
- ledger/types.ts duplicates LedgerPlacementFacts and LedgerDepartmentPeriod.
- moa/types.ts repeats MoaProposalRow fields.
- overtime/types.ts repeats OvertimeAuthorizationRow.
- TimePlacementView and JournalPlacementView are identical in core. Define one shared type.

### Student announcements

File: apps/web/src/lib/features/student/announcements/types.ts

Duplicates announcement filter audience, availability, attachment summary, and feed item from core announcement-feed-view.ts. display.ts repeats the audience union inline.

### Student recruitment external

Files: apps/web/src/lib/features/student/recruitment/external/types.ts and apps/web/src/lib/server/student/recruitment/external/load.server.ts

Both files define the same page data contracts. Make the server import the feature contract.

### Other web copies

- roster-presentation.ts StudentRow duplicates core StudentRow.
- student-form-presentation.ts duplicates ProgramOption and SectionCourseOption.
- broadcasts.svelte duplicates BroadcastRow and BroadcastFile.
- action-payload.ts duplicates StudentDocumentRef, DuplicateMatch, and DuplicateReason.
- ojt/views.ts duplicates war, journal, clearance, folder draft, and announcement core types.
- server/ojt/student.server.ts duplicates WarDayView.
- server/ojt/marketplace.server.ts PostingFields duplicates PostingInput.
- server/postings.server.ts PostingFormValues duplicates PostingInput with a string slots field.
- server/student/account/concerns.server.ts duplicates CreateConcernResult.
- server/student/account/requests.server.ts duplicates inquiry and placement request results.
- adviser/work-records.ts repeats requirement, time, war, and overtime unions as literals.
- file-download-access.server.ts DownloadAccess duplicates StoredFileDownloadAccess.
- roster-checks.ts repeats ImportRowStatus inline.

## 2. Admin presentation and route local duplicates

- admin/home.ts AdminTermFact duplicates core AdminTerm.
- archive-presentation.ts duplicates core ArchiveItem, ArchiveRecord, and ArchiveFilter.
- audit-presentation.ts duplicates core AuditRow and AuditFilter.
- Route page servers redeclare admin presentation row types: terms, sections, section detail, section courses, courses, audit, and staff.
- SectionDetailHeading, TermDetailHeading, and SectionCourseDetailHeading repeat the same shape.

## 3. Repeated action result, failure, and diff shapes

- ActionFailurePayload is identical in communication and student work form servers.
- RequestFailurePayload, NoticeActionPayload, FailurePayload, Failure, and every *ActionData restate the same error, fieldErrors, and intent fields.
- Failure outcome unions repeat { ok: true; value } | { failure; ok: false; status }.
- Diff records repeat { label, before, after }: core ProfileChange, ConsequenceField, DocumentChangeData, ProfileChangeData, and PostingChange.
- Page read unions repeat { kind: "error"; message } | View across work pages.

## 4. Core module duplicates

### Exact cross-file duplicates

- AuditOutcome is defined in academics, requests, and verification.
- PostingApplicationRequirement is defined in applications and internships.
- InterviewNoticeFacts and CancelledInterviewNoticeFacts are defined in applications ports and interview persistence.
- EnrollmentFacts is defined in shared announcement-adviser and placements persistence.
- AdviserPlacementScope is defined in placements scope helper and repository.
- PlacementDateRow is defined in jt-records and placements persistence.
- SlugIdFields is defined in applications and internships persistence.
- AccreditationComplianceRow and AccreditationRow repeat in reporting port and persistence.
- MoaCoverageStatusRow duplicates MoaCoverageFact.
- WarSubmissionHistoryRow and WarSubmissionView are identical.
- NotificationRecord and JobRecord duplicate mapper record types.
- VerifiedCompanyRecord duplicates VerifiedCompanyCandidate.
- OngoingRequestRecord is a Pick of RequestListRecord with two omitted fields.
- RuleRow and VersionRow repeat evidence rule and submission view fields.

### Derivable with Pick, Omit, Partial, or extends

- inbox-types.ts view types derive from record types.
- student-notices-types.ts StudentNoticeItemView extends StudentNotificationRecord.
- time-record-repository.ts prefill, saved, and action types derive from TimeRecordRowView.
- requirements-repository.ts action inputs share a base input.
- requirements-view.ts approved version is a Pick. Detail view extends the list item.
- academics.ts UpdateTermInput equals CreateTermInput.
- notification.ts notice inputs differ only by template type.
- discovery.ts weight values is a mapped partial of weights.
- requests.ts draft and normalized types share a base.
- profile.ts correction draft derives from correction current values.
- students.ts import batch input extends import input.
- identity/staff.ts detail and invitation derive from StaffAccount.
- evidence-workflow-repository.ts rule input omits generated fields from the view.
- external-registration.ts company option omits contact fields from the candidate.
- work-records-repository.ts proposal status row is a Pick of the proposal row.
- placement-views.ts war and narrative views share a base.
- application.ts interview summary is a partial of round summary. Confirmation and offer history share bases.
- inbox-types.ts announcement scope facts extends enrollment facts.
- organizations repository profile update data shares the company profile base.

## 5. Keep separate

- Persistence row types that cross a module boundary and guard a mapper contract.
- The two PlacementDateRow types in journal and placement workflow persistence. One is a full placement record with Date fields and the other is a minimal string or Date input.
- Legacy OJT presentation views whose fields, nullability, or status literals differ from core views, such as ClearanceView, FolderDraftView, and AnnouncementView.
- Coincidental equal shapes with different meaning, such as DocumentSection vs TermsSection.
- Test local fixture interfaces unless shared across specs.

## Resolution notes

- Web feature types now re-export or derive from core public types for requirements, communication, placement, work, announcements, and external registration.
- Shared web action types live in action-payload.ts and action-outcome.server.ts. The diff row types derive from core ProfileChange.
- Shared core helpers live in shared/audit-outcome.ts and shared/prisma-slug-where.ts.
- Core cross-file duplicates use shared types or direct imports. The module boundaries stay enforced by the architecture test.
- Admin detail headings share DetailHeading. Route page servers use the admin presentation row types.
- The final check passed with bun run typecheck, bun run check:fast, and bun run check:architecture.
