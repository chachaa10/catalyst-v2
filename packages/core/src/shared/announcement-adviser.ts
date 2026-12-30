import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Result, Schema } from "effect";

const assignmentScopeRowSchema = Schema.Struct({
  adviserId: Schema.BigInt,
  programId: Schema.NullOr(Schema.BigInt),
  sectionId: Schema.NullOr(Schema.BigInt),
  termId: Schema.BigInt,
  yearLevel: Schema.NullOr(Schema.Finite),
});

const placementAdviserIdRowSchema = Schema.Struct({
  adviserId: Schema.NullOr(Schema.BigInt),
});

interface EnrollmentFacts {
  programId: bigint;
  sectionId: bigint | null;
  termId: bigint;
  yearLevel: number;
}

const ongoingStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalStatuses = ["completed", "cancelled", "terminated"] as const;

export const assignedAdviserIdFor: (
  db: DatabaseClient,
  studentId: bigint,
  enrollments: readonly EnrollmentFacts[]
) => Promise<Result.Result<string | null, RowDecodeError>> = async (
  db: DatabaseClient,
  studentId: bigint,
  enrollments: readonly EnrollmentFacts[]
) => {
  const ongoingPlacementRow = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: { adviserId: true },
    where: { status: { in: [...ongoingStatuses] }, studentId },
  });

  const currentPlacementRow =
    ongoingPlacementRow ??
    (await db.placement.findFirst({
      orderBy: { confirmedAt: "desc" },
      select: { adviserId: true },
      where: { status: { in: [...terminalStatuses] }, studentId },
    }));

  const currentPlacementResult =
    currentPlacementRow === null
      ? Result.succeed<{ adviserId: bigint | null } | null>(null)
      : decodeRowResult(placementAdviserIdRowSchema, currentPlacementRow);

  if (Result.isFailure(currentPlacementResult)) {
    return Result.fail(currentPlacementResult.failure);
  }

  const currentPlacement = currentPlacementResult.success;
  const placementAdviserId = currentPlacement?.adviserId ?? null;

  if (placementAdviserId !== null) {
    return Result.succeed<string | null>(String(placementAdviserId));
  }

  if (enrollments.length === 0) {
    return Result.succeed<string | null>(null);
  }

  const termIds = [
    ...new Set(enrollments.map((enrollment) => enrollment.termId)),
  ];

  const assignmentRows = await db.adviserAssignment.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      adviserId: true,
      programId: true,
      sectionId: true,
      termId: true,
      yearLevel: true,
    },
    where: { status: "active", revokedAt: null, termId: { in: termIds } },
  });

  return Result.map(
    Result.all(
      assignmentRows.map((row) =>
        decodeRowResult(assignmentScopeRowSchema, row)
      )
    ),
    (assignments) => {
      const matching = assignments.find((assignment) =>
        enrollments.some((enrollment) => {
          if (assignment.termId !== enrollment.termId) {
            return false;
          }

          if (assignment.sectionId !== null) {
            return assignment.sectionId === enrollment.sectionId;
          }

          return (
            (assignment.programId === null ||
              assignment.programId === enrollment.programId) &&
            (assignment.yearLevel === null ||
              assignment.yearLevel === enrollment.yearLevel)
          );
        })
      );

      return matching === undefined ? null : String(matching.adviserId);
    }
  );
};
