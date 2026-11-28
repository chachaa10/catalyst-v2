# Placements module

The placements module owns the placement record, the initial folder check, the
private journal, the signed Weekly Accomplishment Report, the recorded hours,
and the Narrative Report decision. The [LCC OJT workflow](../../../../../docs/shared/lcc-ojt-workflow.md)
governs it.

## Layers

| Layer | File | Responsibility |
| --- | --- | --- |
| Domain | `domain/lcc-workflow.ts` | Clearance, journal, WAR, and Narrative rules. All hours are integer minutes. |
| Domain | `domain/placement-policy.ts` | The earlier placement move and end rules |
| Application | `application/clearance.ts` | The folder request and the adviser decision |
| Application | `application/folder-draft.ts` | The private draft of the folder and its status check |
| Application | `application/journal.ts` | The private student note |
| Application | `application/war.ts` | The WAR draft, the signed upload, and the hours decision |
| Application | `application/narrative.ts` | The recorded total, the PEF gate, and the report decision |
| Application | `application/ports/placement-workflow-repository.ts` | Port and service tag |
| Persistence | `persistence/prisma-placement-workflow-repository.ts` | Prisma adapter and audit transactions |
| Contract | `placement-workflow.contract.ts` | Zod schemas for the forms |
| Public | `placements.public.ts` | Module facade |

## Clearance

- Both routes pass one folder check: a Catalyst offer or an outside company.
- For a portal origin the application stays on `PlacementClearance.applicationId`.
  The placement holds `applicationId` null and `courseHours` null, which meets
  `placement_origin_check`.
- An outside host needs no company record. The paper name and address stay on the
  clearance.
- The adviser of the enrollment's section course decides. No other adviser reaches
  the folder.
- A return keeps the clearance pending and asks for the full set. The next upload
  is a new revision of the same clearance.
- A clear writes the placement in the same transaction. The placement keeps the
  adviser of record and the name snapshots.
- A portal offer does not clear a student to start. Only this decision does.

## Initial folder draft

- The draft holds the route, the outside host fields, and one ready student
  document for each folder item. It sits on the student profile.
- A draft is private work. It holds no revision, no decision, and no audit row.
  Only the own student reads or saves it.
- `saveFolderDraft` refuses a file that belongs to another record or holds a
  wrong type. A slot with a null value holds no file.
- `readFolderDraft` answers `open: false` while a clearance is in review or
  cleared. The student screen then keeps the draft away from the folder editor.
  A returned folder answers `open: true` again.
- The Student screen shows "Draft saved" only after the save action answers. A
  sent folder removes the draft, so a later visit cannot send it again.

## Journal

- Only the student creates, edits, reads, or deletes a note. The adviser holds no
  `journal` grant, and the query reads the own placements only.
- The journal is not evidence of hours. The draft copies text and keeps no link.

## Signed WAR

- One report for one placement and one reporting week. The week numbers count
  from the placement start, and the weeks do not overlap.
- The draft holds the daily accomplishments, the net minutes, and the optional
  time ranges. The weekly total is the sum. The draft is editable until a signed
  copy waits for review.
- The signed upload records the SHA-256 of the file. The same content never lands
  twice for one placement. A repeated send of the same file for the same week
  answers with the week on record, so a retry does not count twice. The same
  file for another week is a conflict.
- A report holds at most one open or recorded signed copy.
- The adviser records the minutes from the signed copy. The adviser never changes
  a signed total.
- A return clears the recorded minutes, so the report stops counting. The history
  keeps the earlier decision.
- The recorded total is the sum of the recorded minutes of the placement.

## Target and completion

- The program target comes from `Program.ojtTargetMinutes`. A missing target keeps
  the PEF download and the Narrative acceptance closed.
- The PEF gate compares the recorded minutes with the current target. No value is
  rounded.
- A target change pauses a new PEF download and a new acceptance. A signed PEF
  stays, and a completed record does not change.
- Only the adviser of record accepts the finished Narrative Report. The acceptance
  writes the completion record and sets the placement to completed. The official
  grade stays outside Catalyst.
- The accepted report keeps the target of its decision, and the completion record
  holds the same snapshot. A later target change never rewrites that evidence.
- `readAdviserPlacement` answers `narrativeGate`. The adviser screen names the
  reason that an acceptance waits, so it never offers a refused action.

## Portal read side

The read side answers the Student and Adviser screens with typed DTOs in
`domain/placement-views.ts`. Each use case names its record scope, and the
adapter query holds the scope id.

| Use case | Guard | Role |
| --- | --- | --- |
| `readStudentPlacement` | `placement: read` | Student |
| `readSectionContexts` | `section_course: read` | Student, adviser |
| `listWarWeeks` | `weekly_report: read` | Student, adviser |
| `readWarWeek` | `weekly_report: read` | Student, adviser |
| `listNarrativeHistory` | `narrative_report: read` | Student, adviser |
| `listAdviserPlacements` | `placement: read` | Adviser |
| `readAdviserPlacement` | `placement: read` | Adviser |
| `readAdviserQueue` | `weekly_report: read` and `narrative_report: read` | Adviser |
| `listWarSubmissions` | `weekly_report: read`, own report or assigned placement | Student, adviser |
| `reassignPlacementAdviser` | `placement: move`, a reason | Admin |

- A WAR week carries the report id, so a screen links the detail without a scan.
- The student reads the own draft text. Every other role receives
  `draftDays: null` and the draft summary only. The redaction runs in the use
  case, so the rule holds even when an adapter returns the days.
- A student read of another student's placement answers not found. The student
  scope comes from the signed-in user, never from a form.
- The adviser read filters on `adviserId` in the query, and a placement outside
  the assignment answers not found.

## Reviewer handover

`reassignPlacementAdviser` moves the adviser of record on a live placement.

- The placement keeps its id and its status. Only `adviserId` changes.
- The new adviser must hold an active adviser role for the placement school: the
  institution scope, or the section course scope.
- One `placement.reassign` audit row holds both adviser ids and the reason.
- The former adviser loses every read at once, because each adviser query filters
  on `adviserId`. The new adviser reads the placement, the WAR week, and the
  recorded minutes.
- This path does not use `movePlacement`, which reads the application origin
  only (`clearanceId: null`) and cannot reach a clearance placement.

## Signed revision history

`listWarSubmissions({ actor, reportId })` returns the signed revisions newest
first with the file reference, the status, the recorded minutes, and the return
reason. The student reads the own report and the adviser reads the assigned
placement. The auditor and the employer are refused. The rows hold no draft text.

## School templates

`OjtTemplate` holds one current version for each kind and section course.

| Use case | Guard | Role |
| --- | --- | --- |
| `listOjtTemplates` | `document: read` | Student, adviser |
| `openOjtTemplate` | `document: download` | Student, adviser |
| `publishOjtTemplate` | `document: upload` | Adviser |

- A publish retires the previous current version in the same transaction and
  writes the audit row.
- A list and a download read the current version only. A retired version never
  appears, so an old file does not leak.
- The template document must belong to the section course, hold the
  `ojt_template` type, and be ready.
- The PEF download waits for the program target. The other templates open at any
  time. The adviser reads the PEF without the gate.
- A download returns the store key and the 300 second lifetime. The web layer
  signs the short link.

## Known gaps

- The PEF and the templates are files that the adviser publishes. The template
  publish command is not built yet.
- No notice is sent for a return, a recorded report, or an acceptance.
- The earlier `endPlacement`, `movePlacement`, `overrideCompletion`, and
  `reopenEvaluation` use cases stay for the existing admin screens. The LCC
  baseline has no adviser evaluation and no admin completion override, so those
  three must go with the admin placement detail screen.

## Announcements

An adviser posts a notice to one own section course. The assigned students read it.

| Use case | Guard | Role |
| --- | --- | --- |
| `postAnnouncement` | `announcement: create` on the own section course | Adviser |
| `listAdviserAnnouncements` | `announcement: read` | Adviser |
| `listSectionAnnouncements` | `announcement: read` | Student |
| `updateAnnouncement` | `announcement: update` on the own section course | Adviser |
| `removeAnnouncement` | `announcement: delete`, a reason | Adviser |

- The title needs 3 characters and the body 10. The domain holds the lengths.
- A section course outside the assignment answers forbidden and writes an
  `announcement.create` denial row with the reason `out of scope`. The refusal is
  never a silent empty list.
- A removal sets `status: removed` and `removedAt`, and the audit row holds the
  actor, the reason, and the time. No row is deleted.
- The student board holds the posted notices of the own section courses whose end
  time has not passed.
- A post queues one outbox notice for each active student account of the section.
  The notice holds the title and the section code only, and the send job owns the
  delivery. An edit sends nothing.
- An end time at or before the posting time is a validation error. The read
  filter stays the rule for a notice that runs out. No job flips a notice to
  `expired`.
- An edit keeps the row id and writes an `announcement.update` audit row with the
  changed field names and the previous title.
