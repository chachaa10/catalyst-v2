import type { Database } from "@catalyst-v2/db";
import type {
  PlacementStatus as DbPlacementStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { PlacementWriteOutcome } from "@core/modules/placements/application/placement-writes";
import {
  createPlacementRecordedEvents,
  toPlacementWriteOutcome,
} from "@core/modules/placements/application/placement-writes";
import type {
  AdviserOption,
  PlacementWrite,
  PlacementRow,
  PlacementEnd,
  PlacementsRepository as PlacementsRepositoryKey,
  PlacementViewer,
} from "@core/modules/placements/application/ports/placements-repository";
import type { PlacementStatus } from "@core/modules/placements/domain/placement-policy";
import { canEndPlacement } from "@core/modules/placements/domain/placement-policy";
import { toBigIntId } from "@core/shared/keys";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import { adviserPlacementWhere } from "./placements-adviser-scope";
import {
  adviserNameRowSchema,
  endPlacementCurrentRowSchema,
  endedPlacementRowSchema,
  idRowSchema,
  placementListingRecordSchema,
  placementMinutesRowSchema,
  slugRowSchema,
} from "./placements-row-schemas";

type PlacementsRepositoryPort = typeof PlacementsRepositoryKey.Service;

type PlacementTransaction = DatabaseClient;

type Client = Pick<
  Database,
  "adviserAssignment" | "company" | "placement" | "timeRecord" | "user"
>;

const placementStatusToDomain: (status: string) => PlacementStatus = (
  status
) => {
  if (status === "completed") {
    return "completed";
  }

  if (status === "cancelled" || status === "terminated") {
    return "ended";
  }

  return "active";
};

const databaseStatusesFor: (status: PlacementStatus) => DbPlacementStatus[] = (
  status
) => {
  if (status === "completed") {
    return ["completed"];
  }

  if (status === "ended") {
    return ["cancelled", "terminated"];
  }

  return [
    "pending_requirements",
    "pending_deployment",
    "active",
    "inactive",
    "pending_completion_review",
  ];
};

type PlacementDatabaseReason = Parameters<typeof asPlacementError>[1];

const decode = <A>(
  reason: PlacementDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asPlacementError(cause, reason));

const dbResultCall = <A>(
  reason: PlacementDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asPlacementError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const placementSelect = {
  adviserId: true,
  company: { select: { registeredName: true, slug: true } },
  completedAt: true,
  confirmedAt: true,
  endedAt: true,
  enrollment: { select: { term: { select: { slug: true } } } },
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  program: { select: { slug: true } },
  requiredHoursSnapshot: true,
  section: {
    select: { slug: true, term: { select: { slug: true } } },
  },
  sectionId: true,
  slug: true,
  status: true,
  student: {
    select: {
      studentProfile: { select: { studentId: true } },
    },
  },
  studentId: true,
  supervisorName: true,
} as const;

type PlacementRecord = Prisma.PlacementGetPayload<{
  select: typeof placementSelect;
}>;

const startsAtOf = (row: {
  confirmedAt: Date;
  officialStartDate: Date | null;
}) => (row.officialStartDate ?? row.confirmedAt).toISOString();

const endsAtOf = (row: {
  completedAt: Date | null;
  confirmedAt: Date;
  endedAt: Date | null;
  officialCompletionDate: Date | null;
}) =>
  (
    row.officialCompletionDate ??
    row.completedAt ??
    row.endedAt ??
    row.confirmedAt
  ).toISOString();

const toRow = (rowInput: PlacementRecord, adviserName: string) =>
  Result.map(
    decodeRowResult(placementListingRecordSchema, rowInput),
    (row) =>
      ({
        adviserId: row.adviserId === null ? "" : String(row.adviserId),
        adviserName,
        companyName: row.company.registeredName,
        endsAt: endsAtOf(row),
        id: row.slug,
        startsAt: startsAtOf(row),
        status: placementStatusToDomain(row.status),
        studentCode: row.student.studentProfile?.studentId ?? "",
      }) satisfies PlacementRow
  );

const approvedMinutesFor = async (client: Client, placementId: bigint) => {
  const rows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId, status: "approved" },
  });

  return Result.map(
    Result.all(
      rows.map((row) => decodeRowResult(placementMinutesRowSchema, row))
    ),
    (decodedRows) =>
      decodedRows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0)
  );
};

const sectionCourseIdFor = async (client: Client, row: PlacementRecord) => {
  if (row.sectionId !== null && row.adviserId !== null) {
    const assignment = await client.adviserAssignment.findFirst({
      orderBy: { createdAt: "asc" },
      select: { slug: true },
      where: {
        adviserId: row.adviserId,
        sectionId: row.sectionId,
        status: "active",
      },
    });

    if (assignment !== null) {
      return Result.map(
        decodeRowResult(slugRowSchema, assignment),
        (decoded) => decoded.slug
      );
    }
  }

  return Result.succeed(row.section?.slug ?? "");
};

const toDetail = async (
  client: Client,
  rowInput: PlacementRecord,
  adviserName: string
) => {
  const rowResult = decodeRowResult(placementListingRecordSchema, rowInput);

  if (Result.isFailure(rowResult)) {
    return Result.fail(rowResult.failure);
  }

  const row = rowResult.success;
  const domainStatus = placementStatusToDomain(row.status);

  const sectionCourseIdResult = await sectionCourseIdFor(client, row);
  const approvedMinutesResult = await approvedMinutesFor(client, row.id);

  return sectionCourseIdResult.pipe(
    Result.flatMap((sectionCourseId) =>
      approvedMinutesResult.pipe(
        Result.flatMap((approvedMinutes) =>
          toRow(row, adviserName).pipe(
            Result.map((baseRow) => ({
              ...baseRow,
              companyId: row.company.slug,
              completionId: null,
              completionStatus:
                domainStatus === "completed" ? "completed" : "pending",
              employerConfirmed: false,
              evaluations: [],
              profileId: String(row.studentId),
              programId: row.program.slug,
              sectionCourseId,
              supervisorName: row.supervisorName,
              termId: row.enrollment?.term.slug ?? row.section?.term.slug ?? "",
              totals: {
                approvedHours: approvedMinutes / 60,
                courseHours: row.requiredHoursSnapshot,
              },
            }))
          )
        )
      )
    )
  );
};

const adviserNamesFor = async (client: Client, adviserIds: bigint[]) => {
  const ids = [...new Set(adviserIds)];

  if (ids.length === 0) {
    return Result.succeed(new Map<bigint, string>());
  }

  const advisers = await client.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: ids } },
  });

  return Result.map(
    Result.all(
      advisers.map((adviser) => decodeRowResult(adviserNameRowSchema, adviser))
    ),
    (decoded) => new Map(decoded.map((adviser) => [adviser.id, adviser.name]))
  );
};

const companyScopeFor = async (
  db: Database,
  companyId: string | null,
  userId: bigint | null
) => {
  if (companyId === null || companyId === "" || userId === null) {
    return Result.succeed<{ id: bigint }>({ id: -1n });
  }

  const companyRow = await db.company.findFirst({
    select: { id: true },
    where: { slug: companyId, employerUserId: userId, archivedAt: null },
  });

  return companyRow === null
    ? Result.succeed<{ id: bigint }>({ id: -1n })
    : Result.map(decodeRowResult(idRowSchema, companyRow), (row) => ({
        companyId: row.id,
        externalRequestId: null,
        source: "internal" as const,
      }));
};

const scopeFor = async (db: Database, viewer: PlacementViewer) => {
  const userId = toBigIntId(viewer.userId);

  if (viewer.role === "student") {
    return Result.succeed(
      userId === null ? { id: -1n } : { studentId: userId }
    );
  }

  if (viewer.role === "adviser") {
    return userId === null
      ? Result.succeed({ id: -1n })
      : await adviserPlacementWhere(db, userId);
  }

  if (viewer.role === "company_representative") {
    return await companyScopeFor(db, viewer.companyId, userId);
  }

  return Result.succeed({});
};

interface EndPlacementInput {
  actorId: string;
  effectiveDate: Date;
  placementId: string;
  reason: string;
}

const endPlacementTx: (
  tx: PlacementTransaction,
  input: EndPlacementInput
) => Promise<
  Result.Result<
    PlacementWriteOutcome<PlacementWrite<PlacementEnd>>,
    RowDecodeError
  >
> = async (tx, input) => {
  const events = createPlacementRecordedEvents();

  const currentRow = await tx.placement.findFirst({
    select: { endedAt: true, endReason: true, slug: true, status: true },
    where: { slug: input.placementId },
  });

  if (currentRow === null) {
    return Result.succeed<PlacementWriteOutcome<PlacementWrite<PlacementEnd>>>(
      toPlacementWriteOutcome({ failure: "not_found" }, events)
    );
  }

  const currentResult = decodeRowResult(
    endPlacementCurrentRowSchema,
    currentRow
  );

  if (Result.isFailure(currentResult)) {
    return Result.fail(currentResult.failure);
  }

  const current = currentResult.success;

  if (!canEndPlacement(placementStatusToDomain(current.status))) {
    return Result.succeed<PlacementWriteOutcome<PlacementWrite<PlacementEnd>>>(
      toPlacementWriteOutcome({ failure: "state_blocked" }, events)
    );
  }

  const updatedRow = await tx.placement.update({
    data: {
      endedAt: input.effectiveDate,
      endReason: input.reason,
      status: "terminated",
    },
    select: { endedAt: true, endReason: true, slug: true },
    where: { slug: current.slug },
  });

  const updatedResult = decodeRowResult(endedPlacementRowSchema, updatedRow);

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  events.audits.push({
    action: "placement.end",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: { effectiveDate: input.effectiveDate.toISOString() },
    outcome: "done",
    reason: input.reason,
    targetId: updated.slug,
    targetType: "placement",
  });

  return Result.succeed<PlacementWriteOutcome<PlacementWrite<PlacementEnd>>>(
    toPlacementWriteOutcome(
      {
        value: {
          endedAt:
            updated.endedAt?.toISOString() ?? input.effectiveDate.toISOString(),
          endedReason: updated.endReason ?? input.reason,
          id: updated.slug,
          status: "ended",
        },
      },
      events
    )
  );
};

const getPlacementFor = async (
  db: Database,
  id: string,
  viewer: PlacementViewer
) => {
  const scopeResult = await scopeFor(db, viewer);

  if (Result.isFailure(scopeResult)) {
    return Result.fail(scopeResult.failure);
  }

  const scope = scopeResult.success;

  const row = await db.placement.findFirst({
    select: placementSelect,
    where: { ...scope, slug: id },
  });

  if (row === null) {
    return Result.succeed(null);
  }

  const namesResult = await adviserNamesFor(
    db,
    row.adviserId === null ? [] : [row.adviserId]
  );

  if (Result.isFailure(namesResult)) {
    return Result.fail(namesResult.failure);
  }

  const names = namesResult.success;

  return await toDetail(
    db,
    row,
    row.adviserId === null
      ? "Unknown adviser"
      : (names.get(row.adviserId) ?? "Unknown adviser")
  );
};

const listAdvisersFor = async (db: Database) => {
  const rows = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    where: { archivedAt: null, role: "adviser", status: "active" },
  });

  return Result.map(
    Result.all(rows.map((row) => decodeRowResult(adviserNameRowSchema, row))),
    (decoded) => {
      const byId = new Map<string, AdviserOption>(
        decoded.map((row) => [
          String(row.id),
          { id: String(row.id), name: row.name },
        ])
      );

      return [...byId.values()].toSorted((left, right) =>
        left.name.localeCompare(right.name)
      );
    }
  );
};

interface ListPlacementsQuery {
  search: string;
  status?: PlacementStatus;
  viewer: PlacementViewer;
}

const listPlacementsFor = async (db: Database, query: ListPlacementsQuery) => {
  const scopeResult = await scopeFor(db, query.viewer);

  if (Result.isFailure(scopeResult)) {
    return Result.fail(scopeResult.failure);
  }

  const scope = scopeResult.success;
  const where: Prisma.PlacementWhereInput = { ...scope };

  if (query.status !== undefined) {
    where.status = { in: databaseStatusesFor(query.status) };
  }

  const search = query.search.trim();

  if (search !== "") {
    where.AND = [
      {
        OR: [
          {
            company: {
              registeredName: { contains: search, mode: "insensitive" },
            },
          },
          {
            student: {
              name: { contains: search, mode: "insensitive" },
            },
          },
          {
            student: {
              studentProfile: {
                studentId: { contains: search, mode: "insensitive" },
              },
            },
          },
        ],
      },
    ];
  }

  const rows = await db.placement.findMany({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    take: 100,
    where,
  });

  const adviserNamesResult = await adviserNamesFor(
    db,
    rows.flatMap((row) => (row.adviserId === null ? [] : [row.adviserId]))
  );

  return adviserNamesResult.pipe(
    Result.flatMap((adviserNames) =>
      Result.all(
        rows.map((row) =>
          toRow(
            row,
            row.adviserId === null
              ? "Unknown adviser"
              : (adviserNames.get(row.adviserId) ?? "Unknown adviser")
          )
        )
      )
    )
  );
};

const buildPrismaPlacementsRepository = (db: Database) =>
  ({
    endPlacement: (input) =>
      dbResultCall(
        "write_placement",
        async () => await endPlacementTx(db, input)
      ),

    getPlacement: (id, viewer) =>
      dbResultCall(
        "read_placement",
        async () => await getPlacementFor(db, id, viewer)
      ),

    listAdvisers: () =>
      dbResultCall("read_advisers", async () => await listAdvisersFor(db)),

    listPlacements: (query) =>
      dbResultCall(
        "read_placements",
        async () => await listPlacementsFor(db, query)
      ),
  }) satisfies PlacementsRepositoryPort;

export const createPrismaPlacementsRepository = () =>
  repositoryOnActiveDatabase(buildPrismaPlacementsRepository);
