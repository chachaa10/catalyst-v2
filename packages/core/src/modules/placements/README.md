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
  twice for one placement.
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

## Known gaps

- The PEF and the templates are files that the adviser publishes. The template
  publish command is not built yet.
- No notice is sent for a return, a recorded report, or an acceptance.
- The earlier `endPlacement`, `movePlacement`, `overrideCompletion`, and
  `reopenEvaluation` use cases stay for the existing admin screens. The LCC
  baseline has no adviser evaluation and no admin completion override, so those
  three must go with the admin placement detail screen.
