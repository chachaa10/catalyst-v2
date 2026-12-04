# LCC OJT workflow

Status: Confirmed school baseline. Use source and tests for implemented behavior.

Catalyst connects recruitment, school clearance, signed weekly reports, recorded hours, and final completion. It does not replace paper signatures, attorney seals, the school's grade, or the official forms. See the [official form review](lcc-ojt-template-review.md) and the [glossary](glossary.md).

## Roles

- **Student:** uses a posting or finds an outside company, submits the initial folder, keeps a private journal, prepares WARs, and uploads the Narrative Report.
- **Employer representative:** posts and answers applications after separate company and representative approval. The work supervisor signs WARs and the PEF.
- **Company Auditor:** reviews company registration and representative authority as separate requests. Clearance is not an Auditor decision.
- **OJT Adviser:** shares templates, checks assigned students' folders, records hours from signed WARs, sets program targets, and decides Narrative Reports.
- **Admin:** manages terms, rosters, staff access, and assignments. Aggregate reporting does not include student files or OJT decisions.

## Before OJT

The adviser gives orientation and forms. The student downloads them, edits only fields the form allows, and uses the adviser-signed endorsement and draft MOA to approach a company. An outside company needs no Employer account for the adviser to review the student's folder. For portal recruitment, see [recruitment](recruitment.md).

The student returns the signed acceptance form, sealed MOA, and sealed SCR with the other initial documents. The adviser checks the full set and alone clears the student to start. An offer does not clear the student. A return asks for the full corrected set, keeps the decision history, and leaves OJT unstarted. Keep school paper copies and signatures. The portal stores copies and decisions.

## During OJT

The student keeps private daily notes in their own words. They can create, edit, or delete drafts. The adviser and employer cannot read the journal. Notes do not count as hours evidence.

The student drafts one WAR per placement week, with daily tasks in past tense and quantities where they apply, plus net minutes for each day. The student can reuse selected journal notes. A draft is editable until a signed copy waits for review. The student downloads it, gets the supervisor's signature, and uploads the signed PDF. A WAR filled and signed outside Catalyst can also be uploaded. There is no weekly deadline.

The adviser records minutes from the signed copy. A report holds at most one open or recorded signed copy. The same signed file cannot count twice for one placement. A return clears the counted minutes, keeps the earlier decision, and asks for a signed replacement. If the signed total was wrong, the student obtains a fresh supervisor signature. The adviser does not edit the signed total.

## After OJT

The PEF opens when recorded minutes meet the program target. BSIS is 430 hours. The adviser signs first; the supervisor evaluates and signs the same form. The student fills the school's Ledger and assembles the Narrative Report with the initial documents, Ledger, signed WARs, and signed PEF. Catalyst does not merge the files. The assigned adviser accepts the finished report or returns it with a reason. OJT completes only on adviser acceptance.

A target applies to a program, not to students in other programs. Any adviser assigned to the program can change it. Keep the actor, time, old value, and new value. If no target is confirmed, keep the PEF download and final report acceptance closed. A target increase pauses new PEF downloads and acceptances for unfinished students. Keep signed PEFs and completed records unchanged.

## Source anchors

- [Clearance](../../packages/core/src/modules/placements/application/clearance.ts) and [folder drafts](../../packages/core/src/modules/placements/application/folder-draft.ts)
- [Journal](../../packages/core/src/modules/placements/application/journal.ts), [WAR](../../packages/core/src/modules/placements/application/war.ts), and [narrative completion](../../packages/core/src/modules/placements/application/narrative.ts)
- [School templates](../../packages/core/src/modules/placements/application/ojt-templates.ts) and [workflow tests](../../packages/core/src/modules/placements/test/placements-workflow.test.ts)
- [Database guards](../../packages/db/prisma/migrations/20261126120000_lcc_release_guards/migration.sql)
