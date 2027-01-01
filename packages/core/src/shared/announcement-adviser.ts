import type { DatabaseClient } from "@catalyst-v2/db";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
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

export interface EnrollmentFacts {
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
  const ongoingPlacementRow = await db.orm.public.Placement.select("adviserId")
    .orderBy((p) => p.confirmedAt.desc())
    .where({ studentId })
    .where((p) => p.status.in([...ongoingStatuses]))
    .first();

  const currentPlacementRow =
    ongoingPlacementRow ??
    (await db.orm.public.Placement.select("adviserId")
      .orderBy((p) => p.confirmedAt.desc())
      .where({ studentId })
      .where((p) => p.status.in([...terminalStatuses]))
      .first());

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

  const assignmentRows = await db.orm.public.AdviserAssignment.select(
    "adviserId",
    "programId",
    "sectionId",
    "termId",
    "yearLevel"
  )
    .orderBy((a) => a.createdAt.desc())
    .where({ status: "active", revokedAt: null })
    .where((a) => a.termId.in(termIds))
    .all();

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
