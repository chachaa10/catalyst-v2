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
import type { Database, DatabaseClient as PrismaDatabaseClient } from "@catalyst-v2/db";
import type {
  Collection,
  CollectionRowOf,
  DefaultCollectionTypeState,
  HasRow,
  HasTypeState,
} from "@prisma/orm-postgres/orm-client";
import type { PostgresClient } from "@prisma/orm-postgres/runtime";

type DbContract<T> = T extends PostgresClient<infer C, infer _> ? C : never;
type Contract = DbContract<Database>;

type IncludeRefinement<Model extends string> = Pick<
  Collection<Contract, Model>,
  "select" | "include"
> &
  HasRow<CollectionRowOf<Collection<Contract, Model>>> &
  HasTypeState<DefaultCollectionTypeState> & { readonly modelName: Model };

const dateKeyOf = (value: Date | string | null | undefined) =>
  value === null || value === undefined
    ? null
    : typeof value === "string"
      ? value.slice(0, 10)
      : value.toISOString().slice(0, 10);

export const assertRecordingAllowedOnDates = async (
  client: PrismaDatabaseClient,
  input: { dates: readonly string[]; placementId: bigint },
) => {
  if (input.dates.length === 0) {
    return;
  }

  const placement = await client.orm.public.Placement.select(
    "id",
    "officialStartDate",
    "programId",
    "status",
  )
    .include("branch", (branch: IncludeRefinement<"PostingBranch">) => branch.include("location"))
    .include("company")
    .where({ id: input.placementId })
    .first();

  if (placement === null) {
    throw ojtRecordsNotFoundError("placement");
  }

  const coveragesQuery = client.orm.public.PlacementMoaCoverage.select(
    "agreementReference",
    "coveredFrom",
    "coveredProgramId",
    "coveredUntil",
    "coveredWorkplace",
    "isActive",
    "notarized",
    "slug",
  )
    .where({ isActive: true, placementId: placement.id })
    .all();
  const holdsQuery = client.orm.public.PlacementHold.select("endsOn", "startsOn", "status")
    .where({ placementId: placement.id, status: "active" })
    .all();

  const coverages = await coveragesQuery;
  const holds = await holdsQuery;

  const coverageFacts = coverages.map(
    (row) =>
      ({
        agreementReference: row.agreementReference,
        coveredFrom: dateKeyOf(row.coveredFrom) ?? "",
        coveredProgramId: row.coveredProgramId === null ? null : String(row.coveredProgramId),
        coveredUntil: dateKeyOf(row.coveredUntil),
        coveredWorkplace: row.coveredWorkplace,
        isActive: row.isActive,
        notarized: row.notarized,
        slug: row.slug,
      }) satisfies MoaCoverageFact,
  );

  const holdFacts = holds.map(
    (row) =>
      ({
        endsOn: dateKeyOf(row.endsOn),
        startsOn: dateKeyOf(row.startsOn) ?? "",
        status: row.status === "released" ? "released" : "active",
      }) satisfies PlacementHoldFact,
  );

  const officialStartDate = dateKeyOf(placement.officialStartDate);

  const scope = {
    programId: String(placement.programId),
    workplace: placement.branch?.location.address ?? placement.company.registeredName,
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
  client: PrismaDatabaseClient,
  actorId: string,
  slug: string,
) => {
  const studentId = toBigIntId(actorId);

  if (studentId === null) {
    return null;
  }

  return await client.orm.public.Placement.select("id", "officialStartDate", "slug", "status")
    .where({ slug, studentId })
    .first();
};
