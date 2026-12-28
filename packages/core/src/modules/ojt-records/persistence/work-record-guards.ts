import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import { recordingBlockedReason } from "@core/modules/ojt-records/domain/work-eligibility";
import type {
  MoaCoverageFact,
  PlacementHoldFact,
} from "@core/modules/ojt-records/domain/work-eligibility";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";

const dateKeyOf = (value: Date | null | undefined) =>
  value === null || value === undefined
    ? null
    : value.toISOString().slice(0, 10);

export const assertRecordingAllowedOnDates = async (
  client: DatabaseClient,
  input: { dates: readonly string[]; placementId: bigint }
) => {
  if (input.dates.length === 0) {
    return;
  }

  const placement = await client.placement.findUnique({
    select: {
      branch: { select: { location: { select: { address: true } } } },
      company: { select: { registeredName: true } },
      id: true,
      officialStartDate: true,
      programId: true,
      status: true,
    },
    where: { id: input.placementId },
  });

  if (placement === null) {
    throw ojtRecordsNotFoundError("placement");
  }

  const [coverages, holds] = await Promise.all([
    client.placementMoaCoverage.findMany({
      select: {
        agreementReference: true,
        coveredFrom: true,
        coveredProgramId: true,
        coveredUntil: true,
        coveredWorkplace: true,
        isActive: true,
        notarized: true,
        slug: true,
      },
      where: { isActive: true, placementId: placement.id },
    }),
    client.placementHold.findMany({
      select: { endsOn: true, startsOn: true, status: true },
      where: { placementId: placement.id, status: "active" },
    }),
  ]);

  const coverageFacts = coverages.map(
    (row) =>
      ({
        agreementReference: row.agreementReference,
        coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
        coveredProgramId:
          row.coveredProgramId === null ? null : String(row.coveredProgramId),
        coveredUntil: dateKeyOf(row.coveredUntil),
        coveredWorkplace: row.coveredWorkplace,
        isActive: row.isActive,
        notarized: row.notarized,
        slug: row.slug,
      }) satisfies MoaCoverageFact
  );

  const holdFacts = holds.map(
    (row) =>
      ({
        endsOn: dateKeyOf(row.endsOn),
        startsOn: dateKeyOf(row.startsOn) ?? "",
        status: row.status === "released" ? "released" : "active",
      }) satisfies PlacementHoldFact
  );

  const officialStartDate = dateKeyOf(placement.officialStartDate);

  const scope = {
    programId: String(placement.programId),
    workplace:
      placement.branch?.location.address ?? placement.company.registeredName,
  };

  for (const date of input.dates) {
    const blocked = recordingBlockedReason({
      coverages: coverageFacts,
      date,
      holds: holdFacts,
      officialStartDate,
      placementStatus: placement.status,
      scope,
    });

    if (blocked !== null) {
      throw ojtRecordsConflictError("recording_blocked", { status: blocked });
    }
  }
};

export const placementForStudentSlug = async (
  client: DatabaseClient,
  actorId: string,
  slug: string
) => {
  const studentId = toBigIntId(actorId);

  if (studentId === null) {
    return null;
  }

  return await client.placement.findFirst({
    select: { id: true, officialStartDate: true, slug: true, status: true },
    where: { slug, studentId },
  });
};
