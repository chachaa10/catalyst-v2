import { and } from "@catalyst-v2/db";
import { placementDatabaseError } from "@core/modules/placements/application/placement-errors";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

export interface InternalPlacement {
  adviserId: bigint | null;
  applicationId: bigint;
  branchId: bigint | null;
  companyId: bigint;
  confirmedAt: Date;
  creditCeilingHoursSnapshot: number | null;
  enrollmentId: bigint;
  pefThresholdHoursSnapshot: number | null;
  positionTitle: string;
  postingId: bigint;
  programId: bigint;
  requiredHoursSnapshot: number;
  schedule: string | null;
  sectionId: bigint | null;
  slug: string;
  studentId: bigint;
  workArrangement: "onsite";
  workLocation: string;
}

export const createInternalPlacement = (input: InternalPlacement) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) =>
        placementDatabaseError("confirm_external_placement", cause),
      try: async () => {
        await db.orm.public.ExternalPlacementRequest.where((x) =>
          and(
            x.studentId.eq(input.studentId),
            x.status.in([
              "draft",
              "submitted",
              "under_review",
              "needs_revision",
              "approved",
            ])
          )
        ).updateAndCount({
          decidedAt: input.confirmedAt,
          status: "withdrawn",
        });
        await db.orm.public.Placement.select("slug").create({
          ...input,
          source: "internal",
          status: "pending_requirements",
        });

        return await confirmedPlacementCountForBranch(db, input);
      },
    })
  );

export const countedPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
  "completed",
] as const;

export const confirmedPlacementCountForBranch = async (
  client: DatabaseClient,
  input: {
    branchId: bigint | null;
    postingId: bigint;
  }
) =>
  await client.orm.public.Placement.where((x) =>
    and(
      x.branchId.eq(input.branchId),
      x.postingId.eq(input.postingId),
      x.source.eq("internal"),
      x.status.in([...countedPlacementStatuses])
    )
  )
    .aggregate((a) => ({ total: a.count() }))
    .then((r) => r.total);
