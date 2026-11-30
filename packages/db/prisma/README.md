# LCC first-release schema

Sources: [LCC workflow](../../../docs/shared/lcc-ojt-workflow.md), [role workflows](../../../docs/README.md#2-first-release-guidance), and [privacy requirements](../../../docs/shared/privacy-and-terms.md).

## Record map

| Area | Records |
| --- | --- |
| School setup | `Program` names one OJT course and holds a nullable hours target. `OjtTemplate` keeps form versions and adviser instructions for a section course. |
| Recruitment | `RecruitmentReviewRequest` holds either company registration or representative authority. `RecruitmentSubmission` keeps evidence and decisions by revision. `RecruitmentReviewConflict` records auditors who cannot claim a request again. |
| Application | `Application` can link an adviser-signed endorsement. It records file-sharing consent, its withdrawal, the first useful response, and a dated next step. |
| Clearance | `PlacementClearance` supports a posting or outside host. `ClearanceSubmission` keeps each folder review. Paper-only review does not need an upload. |
| Weekly work | `JournalEntry` and `WarDraft` are private records. `WeeklyAccomplishmentReport` defines a week. `WarSubmission` links a signed PDF to the adviser decision. |
| Completion | `NarrativeSubmission` keeps each submitted report and outcome. Acceptance saves the recorded hours and target at the time of the decision. |
| Privacy | `TermsVersion` and `TermsAcceptance` are separate from application consent. A `DataSubjectRequest` can come from a person without an account. |

## Release guards

The [guard migration](migrations/20261126120000_lcc_release_guards/migration.sql) adds compatible constraints and query indexes. It keeps the existing rows and values.

| Guard | Rule |
| --- | --- |
| Signed file copy | `WarSubmission.placementId` holds the placement of its report. The composite link keeps the report and the placement together. |
| One signed file | `(placementId, contentSha256)` is unique. The same signed file does not count hours on a second week of one placement. |
| One recorded week | `(reportId, revision)` stays unique. The earlier partial index still allows one open or recorded decision per week. |
| Decision time | Every LCC decision comes at or after its own submission. |
| Recorded length | A recorded week holds at most seven full days of minutes. |
| Draft shifts | Draft time ranges on one day do not overlap. |
| Auditor queue | An open-request index serves the company and representative queue by kind and arrival. |

The backend must set `placementId` on each new WAR submission. The migration fills the value for existing rows from the report. The generated client adds the field, and no existing query changes.

## Seed data

The [seed](seed.ts) covers the five roles and both placement routes.

| Record | Sample state |
| --- | --- |
| Clearance | A returned folder with a missing seal, a cleared folder, and one folder in review without a placement. |
| Outside host | One placement with no application and no company account. The adviser clears the same folder check. |
| WAR | A recorded week, a returned week with a signed revision, a week in review, and a draft with split shifts. |
| Narrative report | One accepted report per route, one returned report with a newer revision in review, and one returned report below the target. |
| Hours target | BSIS at 430 hours and BSBA at 300 hours. An unconfirmed program keeps the PEF download and the acceptance closed. |
| Recruitment | An approved company, an approved representative, a returned request, and an open request with a declared conflict. |
| Privacy | One Terms version with one account that did not accept it yet. |

Run `bun run check:invariants` against a seeded local database. It writes a row that each guard must reject, then rolls the whole transaction back.

## Migration and cutover

To check the local Prisma adapter and migration URL, start the Compose database with `bun run db:up`, then run `bun run db:generate`. From the repository root, run `node --import tsx --test packages/db/scripts/check-docker-prisma.ts`. The check uses `DATABASE_URL_UNPOOLED` for migrations and reads back a row written through the app's Prisma factory. It leaves one disposable `catalyst_prisma_*` database in the local Docker container per run.

The [migration](migrations/20261125144500_lcc_ojt_first_release/migration.sql) adds the LCC records. It does not remove old columns, tables, or records. It preserves both earlier course entries where they exist. Do not choose an OJT course or copy hours targets from old course defaults without school confirmation.

Earlier placement records keep their application and course fields. An LCC placement links to its clearance instead. Do not count older time entries or weekly approvals as signed WARs. Do not copy an earlier accreditation or Admin approval into an LCC recruitment decision.

Database constraints protect record links, revision numbers, and decision fields. They block duplicate current reviews, overlapping WAR weeks, and more than one recorded WAR submission per week. They do not grant document access or check a signature.

Before release, connect the use cases and check these rules in their transactions:

- Check the current adviser and the matching enrollment before clearance or completion. Keep the placement change and the decision in the same transaction.
- Check the verified file and week before you record WAR hours. Keep the old total and reason in the audit trail if the adviser corrects a transcription error.
- Log changes to program hours targets with the adviser, time, old value, and new value. Recheck the current target when the student downloads the PEF or the adviser accepts the Narrative Report.
- Check the most recent company and representative approvals before recruitment. Recheck company proof after a legal identity change. Do not expose recruitment or student evidence outside its scope.
- Enforce Terms acceptance and privacy controls in the app. Do not route student files through the general storage probe.

Rehearse the migration on a disposable copy before applying it to a shared database. Verify both placement routes and try a returned folder, duplicate WAR upload, target change, and conflicting auditor claim. Record the cutover and rollback steps in `ROADMAP.md` before release.
