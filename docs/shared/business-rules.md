# Business Rules

Role: shared (all roles)
Last updated: 2026-11-18
Status: Draft

The [LCC OJT baseline](lcc-ojt-workflow.md) takes precedence over old rules for accreditation, daily time entries, weekly deadlines, adviser timers, and two evaluations. Do not use those old rules to implement the current release.

## 1. How to read a rule

- Each rule is one sentence.
- Each rule links to the decision that created it.
- A rule holds the number and the sentence only. The decision holds the reason.
- Read the [LCC workflow](lcc-ojt-workflow.md) before you use an older rule or decision.
- Revised rules keep their IDs for traceability. Retired rules do not apply to the first release.

## 2. Rule index

| ID | Rule | Decision |
| --- | --- | --- |
| [BR-001](business-rules-a-access.md#br-001-auditor-decides-the-evidence) | The auditor decides the evidence | ADM-D-002 |
| [BR-002](business-rules-a-access.md#br-002-auditor-decides-recruitment-access) | Auditor decides recruitment access | SYS-DD-025 |
| [BR-003](business-rules-a-access.md#br-003-two-active-admins) | Two active admins | ADM-D-003 |
| [BR-004](business-rules-a-access.md#br-004-setup-command-resets-a-lost-admin) | Setup command resets a lost admin | ADM-D-003 |
| [BR-005](business-rules-c-work.md#br-005-five-reports) | Current reporting scope | SYS-DD-025, SYS-DD-026 |
| [BR-006](business-rules-a-access.md#br-006-fixed-permission-names) | Fixed permission names | ADM-D-005 |
| [BR-007](business-rules-a-access.md#br-007-student-id-sign-in) | Student ID sign-in | ADM-D-006 |
| [BR-008](business-rules-a-access.md#br-008-one-email-at-import) | One email at import | ADM-D-006 |
| [BR-009](business-rules-b-academics.md#br-009-section-code-format) | Section code format | ADM-D-007 |
| [BR-010](business-rules-b-academics.md#br-010-student-keeps-the-section) | Student keeps the section | ADM-D-007 |
| [BR-011](business-rules-b-academics.md#br-011-ojt-year-mapping) | OJT year mapping | ADM-D-037 |
| [BR-012](business-rules-b-academics.md#br-012-program-hours-target) | Program hours target | ADM-D-039 |
| [BR-013](business-rules-b-academics.md#br-013-active-term-accepts-new-records) | Active term accepts new records | ADM-D-009 |
| [BR-014](business-rules-b-academics.md#br-014-closed-term-keeps-work-open) | Closed term keeps work open | ADM-D-009 |
| [BR-015](business-rules-b-academics.md#br-015-adviser-change-applies-to-new-placements) | Adviser change applies to new placements | ADM-D-010 |
| [BR-016](business-rules-b-academics.md#br-016-one-row-per-student-id) | One row per student ID | ADM-D-011 |
| [BR-017](business-rules-b-academics.md#br-017-re-import-updates-the-record) | Re-import updates the record | ADM-D-011 |
| [BR-018](business-rules-a-access.md#br-018-staff-invitation-link) | Staff invitation link | ADM-D-012 |
| [BR-019](business-rules-b-academics.md#br-019-one-active-term) | One active term | ADM-D-013 |
| [BR-020](business-rules-a-access.md#br-020-company-resubmission) | Company resubmission | ADM-D-014 |
| [BR-021](business-rules-a-access.md#br-021-one-active-company) | One active company | ADM-D-015 |
| [BR-022](business-rules-a-access.md#br-022-override-guard) | Override guard | ADM-D-016 |
| [BR-023](business-rules-a-access.md#br-023-suspension-stops-new-work) | Suspension stops new work | ADM-D-017 |
| [BR-024](business-rules-a-access.md#br-024-block-a-duplicate-company) | Block a duplicate company | ADM-D-018 |
| [BR-025](business-rules-a-access.md#br-025-six-overrides) | Six overrides | ADM-D-019 |
| [BR-026](business-rules-b-academics.md#br-026-student-record-fields) | Student record fields | ADM-D-020 |
| [BR-027](business-rules-c-work.md#br-027-four-admin-notices) | Admin notice scope | ADM-D-038 |
| [BR-028](business-rules-c-work.md#br-028-admin-global-report-content) | Aggregate Admin reports | ADM-D-038 |
| [BR-029](business-rules-c-work.md#br-029-audit-row-content) | Audit row content | ADM-D-023 |
| [BR-030](business-rules-c-work.md#br-030-audit-retention) | Audit retention | ADM-D-023 |
| [BR-031](business-rules-c-work.md#br-031-school-day-clock) | No Admin review timer | ADM-D-038 |
| [BR-032](business-rules-a-access.md#br-032-adviser-owns-the-weekly-decisions) | Adviser owns the weekly decisions | ADV-D-001 |
| [BR-033](business-rules-a-access.md#br-033-only-the-current-adviser-of-record) | Only the current adviser of record | ADV-D-002 |
| [BR-034](business-rules-c-work.md#br-034-employer-comment-is-optional) | Employer comment on WAR | Retired |
| [BR-035](business-rules-c-work.md#br-035-rejection-creates-a-revision) | Signed correction creates a revision | SYS-DD-025 |
| [BR-036](business-rules-c-work.md#br-036-the-week-runs-monday-to-sunday) | WAR reporting week | SYS-DD-025 |
| [BR-037](business-rules-c-work.md#br-037-late-entry-recomputes-the-hours) | Late entry recomputes the hours | Retired |
| [BR-038](business-rules-c-work.md#br-038-no-revision-limit) | No revision limit | ADV-D-007 |
| [BR-039](business-rules-a-access.md#br-039-adviser-read-scope) | Adviser read scope | ADV-D-008 |
| [BR-040](business-rules-c-work.md#br-040-five-criteria-evaluation) | Five criteria evaluation | Retired |
| [BR-041](business-rules-c-work.md#br-041-employer-confirms-first) | One PEF and adviser acceptance | SYS-DD-025 |
| [BR-042](business-rules-c-work.md#br-042-no-report-no-count) | Only recorded signed hours count | SYS-DD-025 |
| [BR-043](business-rules-c-work.md#br-043-one-school-day-calendar) | No adviser review timer | ADV-D-020 |
| [BR-044](business-rules-c-work.md#br-044-three-adviser-notices) | Three adviser notices | ADV-D-013 |
| [BR-045](business-rules-c-work.md#br-045-workload-report-columns) | Adviser workload | SYS-DD-025 |
| [BR-046](business-rules-c-work.md#br-046-employer-scores-stay-hidden) | Employer scores stay hidden | Retired |
| [BR-047](business-rules-c-work.md#br-047-announcement-audience) | Announcement audience | ADV-D-016 |
| [BR-048](business-rules-c-work.md#br-048-announcement-delivery) | Announcement delivery | ADV-D-017 |
| [BR-049](business-rules-c-work.md#br-049-announcement-control) | Announcement control | ADV-D-018 |
| [BR-050](business-rules-c-work.md#br-050-announcement-lifetime) | Announcement lifetime | ADV-D-019 |
| [BR-051](business-rules-c-work.md#br-051-student-owns-the-journey) | Student owns the journey | STU-D-001 |
| [BR-052](business-rules-b-academics.md#br-052-four-eligibility-facts) | Four eligibility facts | STU-D-002 |
| [BR-053](business-rules-b-academics.md#br-053-one-application-per-posting) | One application per posting | STU-D-003 |
| [BR-054](business-rules-b-academics.md#br-054-the-offer-answer) | The offer answer | STU-D-004 |
| [BR-055](business-rules-b-academics.md#br-055-no-application-cap) | No application cap | STU-D-005 |
| [BR-056](business-rules-b-academics.md#br-056-posting-fields) | Posting fields | STU-D-006 |
| [BR-057](business-rules-b-academics.md#br-057-one-reapply) | One reapply | STU-D-007 |
| [BR-058](business-rules-c-work.md#br-058-student-invitation-link) | Student invitation link | Revised |
| [BR-059](business-rules-c-work.md#br-059-time-entry-fields) | Time entry fields | Retired |
| [BR-060](business-rules-c-work.md#br-060-sixteen-hours-a-day) | Sixteen hours a day | Retired |
| [BR-061](business-rules-c-work.md#br-061-upload-window) | No WAR upload deadline | SYS-DD-025 |
| [BR-062](business-rules-c-work.md#br-062-data-subject-request-scope) | Data subject request scope | STU-D-011 |
| [BR-063](business-rules-c-work.md#br-063-program-change) | Program change | STU-D-012 |
| [BR-064](business-rules-c-work.md#br-064-staged-student-accounts) | Staged student accounts | ADM-D-025 |
| [BR-065](business-rules-c-work.md#br-065-generated-first-password) | Generated first password | STU-D-013 |
| [BR-066](business-rules-c-work.md#br-066-invitation-email) | Invitation email | STU-D-014 |
| [BR-067](business-rules-c-work.md#br-067-employer-owns-the-company-work) | Employer owns recruitment work | SYS-DD-025 |
| [BR-068](business-rules-a-access.md#br-068-employer-registration) | Employer registration | SYS-DD-025 |
| [BR-069](business-rules-a-access.md#br-069-company-evidence) | Company evidence | EMP-D-003 |
| [BR-070](business-rules-b-academics.md#br-070-posting-gate) | Recruitment approval gate | SYS-DD-025 |
| [BR-071](business-rules-b-academics.md#br-071-posting-lifecycle) | Posting lifecycle | EMP-D-004 |
| [BR-072](business-rules-a-access.md#br-072-company-fields) | Company fields | EMP-D-005 |
| [BR-073](business-rules-a-access.md#br-073-optional-company-fields) | Optional company fields | EMP-D-005 |
| [BR-074](business-rules-b-academics.md#br-074-posting-fields) | Posting fields | EMP-D-006 |
| [BR-075](business-rules-b-academics.md#br-075-slot-count) | Slot count | EMP-D-006 |
| [BR-076](business-rules-b-academics.md#br-076-document-terms) | Document terms | EMP-D-007 |
| [BR-077](business-rules-b-academics.md#br-077-applicant-documents) | Resume and signed endorsement | SYS-DD-025 |
| [BR-078](business-rules-a-access.md#br-078-membership-switch) | Membership switch | EMP-D-009 |
| [BR-079](business-rules-c-work.md#br-079-supervisor-holds-no-account) | Supervisor signs outside Catalyst | SYS-DD-025 |
| [BR-080](business-rules-a-access.md#br-080-employer-password) | Employer password | EMP-D-011 |
| [BR-081](business-rules-a-access.md#br-081-rejected-case-returns) | Rejected case returns | EMP-D-012 |
| [BR-082](business-rules-b-academics.md#br-082-interview-record) | Interview record | EMP-D-013 |
| [BR-083](business-rules-b-academics.md#br-083-offer-withdrawal) | Offer withdrawal | EMP-D-014 |
| [BR-084](business-rules-a-access.md#br-084-auditor-verifies) | Separate company and representative reviews | SYS-DD-025 |
| [BR-085](business-rules-a-access.md#br-085-case-assignment) | Case assignment | AUD-D-002 |
| [BR-086](business-rules-a-access.md#br-086-case-evidence) | Separate recruitment evidence | SYS-DD-025 |
| [BR-087](business-rules-a-access.md#br-087-decision-with-a-reason) | Decision with a reason | AUD-D-004 |
| [BR-088](business-rules-a-access.md#br-088-accreditation-period) | Accreditation period | Retired |
| [BR-089](business-rules-a-access.md#br-089-review-request-claim) | Review Request claim | AUD-D-009 |
| [BR-090](business-rules-a-access.md#br-090-term-end-closes-the-case) | Term end closes the case | Retired |
| [BR-091](business-rules-a-access.md#br-091-three-auditor-notices) | Three auditor notices | AUD-D-007 |
| [BR-092](business-rules-a-access.md#br-092-conflict-of-interest) | Conflict of interest | AUD-D-008 |
| [BR-093](business-rules-a-access.md#br-093-student-id-format) | Student ID format | ADM-D-026 |
| [BR-094](business-rules-a-access.md#br-094-report-file-terms) | Report file terms | STU-D-015 |
| [BR-095](business-rules-a-access.md#br-095-rejection-reason) | Rejection reason | ADV-D-016 |
| [BR-096](business-rules-a-access.md#br-096-evidence-location) | Evidence location | ADM-D-027 |
| [BR-097](business-rules-a-access.md#br-097-read-with-no-reason) | Read with no reason | ADM-D-028 |
| [BR-098](business-rules-a-access.md#br-098-import-refuses-a-live-placement) | Import refuses a live placement | ADM-D-029 |
| [BR-099](business-rules-a-access.md#br-099-suspension-cancels-open-work) | Suspension cancels open work | ADM-D-030 |
| [BR-100](business-rules-a-access.md#br-100-deactivation-effects) | Deactivation effects | ADM-D-031 |
| [BR-101](business-rules-a-access.md#br-101-hours-sum-across-placements) | Hours sum across placements | ADM-D-032 |
| [BR-102](business-rules-a-access.md#br-102-notification-record) | Notification record | ADM-D-033 |
| [BR-103](business-rules-a-access.md#br-103-student-evaluation-view) | Student evaluation view | Retired |
| [BR-104](business-rules-c-work.md#br-104-record-retention) | Record retention | ADM-D-036 |
| [BR-105](business-rules-c-work.md#br-105-completion-form) | Completion form | Retired |
| [BR-106](business-rules-c-work.md#br-106-student-notices) | Student notice scope | SYS-DD-025 |
| [BR-107](business-rules-c-work.md#br-107-employer-notices) | Employer notice scope | SYS-DD-025 |

## 3. Rule files

| File | Content |
| --- | --- |
| [business-rules-a-access.md](business-rules-a-access.md) | Identity, access, and company rules |
| [business-rules-b-academics.md](business-rules-b-academics.md) | Academic, posting, and application rules |
| [business-rules-c-work.md](business-rules-c-work.md) | Placement, time, evaluation, document, and record rules |

## 11. Revised or retired rules
