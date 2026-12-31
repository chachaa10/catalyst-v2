import type { Database, DatabaseClient, ResultType } from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
import { placementNotFoundError } from "@core/modules/placements/application/placement-errors";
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
import { Effect, Result } from "effect";

import { asPlacementError } from "./persistence-errors";
import {
  adviserNameRowSchema,
  endPlacementCurrentRowSchema,
  endedPlacementRowSchema,
  idRowSchema,
  placementAdviserScopeAssignmentSchema,
  placementListingRecordSchema,
  placementMinutesRowSchema,
  slugRowSchema,
} from "./placements-row-schemas";

type PlacementsRepositoryPort = typeof PlacementsRepositoryKey.Service;

type PlacementTransaction = DatabaseClient;

type Client = DatabaseClient;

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

const databaseStatusesFor: (
  status: PlacementStatus
) => readonly PlacementRecord["status"][] = (status) => {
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

const parseDate = (value: string | null) =>
  value === null ? null : new Date(`${value}T00:00:00.000Z`);

const requireRelation = <T>(value: T | null) => {
  if (value === null) {
    throw placementNotFoundError("placement");
  }

  return value;
};

const placementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement.select(
    "adviserId",
    "completedAt",
    "confirmedAt",
    "endedAt",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "requiredHoursSnapshot",
    "sectionId",
    "slug",
    "status",
    "studentId",
    "supervisorName"
  )
    .include("company", (company) => company.select("registeredName", "slug"))
    .include("enrollment", (enrollment) =>
      enrollment.include("term", (term) => term.select("slug"))
    )
    .include("program", (program) => program.select("slug"))
    .include("section", (section) =>
      section.select("slug").include("term", (term) => term.select("slug"))
    )
    .include("student", (student) =>
      student.include("studentProfile", (profile) =>
        profile.select("studentId")
      )
    );

type PlacementRecord = ResultType<ReturnType<typeof placementQuery>>;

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

const toListingInput = (rowInput: PlacementRecord) => ({
  ...rowInput,
  company: requireRelation(rowInput.company),
  enrollment:
    rowInput.enrollment === null
      ? null
      : {
          ...rowInput.enrollment,
          term: requireRelation(rowInput.enrollment.term),
        },
  officialCompletionDate: parseDate(rowInput.officialCompletionDate),
  officialStartDate: parseDate(rowInput.officialStartDate),
  program: requireRelation(rowInput.program),
  section:
    rowInput.section === null
      ? null
      : {
          ...rowInput.section,
          term: requireRelation(rowInput.section.term),
        },
  student: requireRelation(rowInput.student),
});

const toRow = (rowInput: PlacementRecord, adviserName: string) =>
  Result.map(
    decodeRowResult(placementListingRecordSchema, toListingInput(rowInput)),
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
  const rows = await client.orm.public.TimeRecord.select("renderedMinutes")
    .where({ placementId, status: "approved" })
    .all();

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
    const assignment = await client.orm.public.AdviserAssignment.select("slug")
      .orderBy((a) => a.createdAt.asc())
      .where({
        adviserId: row.adviserId,
        sectionId: row.sectionId,
        status: "active",
      })
      .first();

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
  const rowResult = decodeRowResult(
    placementListingRecordSchema,
    toListingInput(rowInput)
  );

  if (Result.isFailure(rowResult)) {
    return Result.fail(rowResult.failure);
  }

  const row = rowResult.success;
  const domainStatus = placementStatusToDomain(row.status);

  const sectionCourseIdResult = await sectionCourseIdFor(client, rowInput);
  const approvedMinutesResult = await approvedMinutesFor(client, rowInput.id);

  return sectionCourseIdResult.pipe(
    Result.flatMap((sectionCourseId) =>
      approvedMinutesResult.pipe(
        Result.flatMap((approvedMinutes) =>
          toRow(rowInput, adviserName).pipe(
            Result.map((baseRow) => ({
              ...baseRow,
              companyId: row.company.slug,
              completionId: null,
              completionStatus:
                domainStatus === "completed" ? "completed" : "pending",
              employerConfirmed: false,
              evaluations: [],
              profileId: String(rowInput.studentId),
              programId: row.program.slug,
              sectionCourseId,
              supervisorName: row.supervisorName,
              termId:
                toListingInput(rowInput).enrollment?.term.slug ??
                toListingInput(rowInput).section?.term.slug ??
                "",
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

  const advisers = await client.orm.public.User.select("id", "name")
    .where((user) => user.id.in(ids))
    .all();

  return Result.map(
    Result.all(
      advisers.map((adviser) => decodeRowResult(adviserNameRowSchema, adviser))
    ),
    (decoded) => new Map(decoded.map((adviser) => [adviser.id, adviser.name]))
  );
};

const companyScopeFor: (
  db: Database,
  companyId: string | null,
  userId: bigint | null
) => Promise<
  Result.Result<{ id: bigint } | { companyId: bigint }, RowDecodeError>
> = async (db, companyId, userId) => {
  if (companyId === null || companyId === "" || userId === null) {
    return Result.succeed({ id: -1n });
  }

  const companyRow = await db.orm.public.Company.select("id")
    .where((company) =>
      and(
        company.slug.eq(companyId),
        company.employerUserId.eq(userId),
        company.archivedAt.eq(null)
      )
    )
    .first();

  return companyRow === null
    ? Result.succeed<{ id: bigint }>({ id: -1n })
    : Result.map(decodeRowResult(idRowSchema, companyRow), (row) => ({
        companyId: row.id,
      }));
};

interface AdviserPlacementScope {
  readonly programId: bigint;
  readonly sectionId: bigint | null;
  readonly termId: bigint;
}

const adviserPlacementScopeFor: (
  db: Database,
  adviserId: bigint
) => Promise<Result.Result<PlacementScope, RowDecodeError>> = async (
  db,
  adviserId
) => {
  const rows = await db.orm.public.AdviserAssignment.select(
    "programId",
    "sectionId",
    "termId"
  )
    .include("section", (section) => section.select("programId", "termId"))
    .orderBy((assignment) => assignment.createdAt.asc())
    .where((assignment) =>
      and(
        assignment.adviserId.eq(adviserId),
        assignment.revokedAt.eq(null),
        assignment.status.eq("active")
      )
    )
    .all();

  return Result.map(
    Result.all(
      rows.map((row) =>
        decodeRowResult(placementAdviserScopeAssignmentSchema, row)
      )
    ),
    (decoded) => {
      const scopes: AdviserPlacementScope[] = decoded.flatMap((row) => {
        const programId = row.programId ?? row.section?.programId ?? null;

        return programId === null
          ? []
          : [{ programId, sectionId: row.sectionId, termId: row.termId }];
      });

      return scopes.length === 0
        ? { kind: "id", id: -1n }
        : { kind: "adviserScoped", adviserId, scopes };
    }
  );
};

type PlacementScope =
  | { kind: "none" }
  | { kind: "id"; id: bigint }
  | { kind: "student"; studentId: bigint }
  | { kind: "adviser"; adviserId: bigint }
  | {
      kind: "adviserScoped";
      adviserId: bigint;
      scopes: readonly AdviserPlacementScope[];
    }
  | { kind: "company"; companyId: bigint };

const scopeFor: (
  db: Database,
  viewer: PlacementViewer
) => Promise<Result.Result<PlacementScope, RowDecodeError>> = async (
  db,
  viewer
) => {
  const userId = toBigIntId(viewer.userId);

  if (viewer.role === "student") {
    return Result.succeed(
      userId === null
        ? { kind: "id", id: -1n }
        : { kind: "student", studentId: userId }
    );
  }

  if (viewer.role === "adviser") {
    return userId === null
      ? Result.succeed<PlacementScope>({ kind: "id", id: -1n })
      : await adviserPlacementScopeFor(db, userId);
  }

  if (viewer.role === "company_representative") {
    const result = await companyScopeFor(db, viewer.companyId, userId);

    if (Result.isFailure(result)) {
      return Result.fail(result.failure);
    }

    const scope = result.success;

    return Result.succeed(
      "companyId" in scope
        ? { kind: "company", companyId: scope.companyId }
        : { kind: "id", id: scope.id }
    );
  }

  return Result.succeed({ kind: "none" });
};

const scopedPlacementQuery = (db: Database, scope: PlacementScope) => {
  const query = placementQuery(db);

  switch (scope.kind) {
    case "id": {
      return query.where({ id: scope.id });
    }

    case "student": {
      return query.where({ studentId: scope.studentId });
    }

    case "adviser": {
      return query.where({ adviserId: scope.adviserId });
    }

    case "adviserScoped": {
      const { adviserId, scopes } = scope;

      return query.where((placement) =>
        and(
          placement.adviserId.eq(adviserId),
          or(
            ...scopes.map((adviserScope) =>
              and(
                placement.programId.eq(adviserScope.programId),
                or(
                  placement.enrollment.some((enrollment) =>
                    enrollment.termId.eq(adviserScope.termId)
                  ),
                  and(
                    placement.enrollmentId.eq(null),
                    placement.section.some((section) =>
                      section.termId.eq(adviserScope.termId)
                    )
                  )
                ),
                ...(adviserScope.sectionId === null
                  ? []
                  : [placement.sectionId.eq(adviserScope.sectionId)])
              )
            )
          )
        )
      );
    }

    case "company": {
      return query.where((placement) =>
        and(
          placement.company.some((company) => company.id.eq(scope.companyId)),
          placement.externalRequestId.eq(null),
          placement.source.eq("internal")
        )
      );
    }

    case "none": {
      return query;
    }

    default: {
      return query;
    }
  }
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

  const currentRow = await tx.orm.public.Placement.select(
    "endedAt",
    "endReason",
    "slug",
    "status"
  )
    .where({ slug: input.placementId })
    .first();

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

  const updatedRow = await tx.orm.public.Placement.select(
    "endedAt",
    "endReason",
    "slug"
  )
    .where({ slug: current.slug })
    .updateFirst({
      endedAt: input.effectiveDate,
      endReason: input.reason,
      status: "terminated",
    });

  if (updatedRow === null) {
    return Result.succeed<PlacementWriteOutcome<PlacementWrite<PlacementEnd>>>(
      toPlacementWriteOutcome({ failure: "not_found" }, events)
    );
  }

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

  const row = await scopedPlacementQuery(db, scopeResult.success)
    .where({ slug: id })
    .first();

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
  const rows = await db.orm.public.User.select("id", "name")
    .orderBy((user) => user.name.asc({ nulls: "last" }))
    .where({ archivedAt: null, role: "adviser", status: "active" })
    .all();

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

  const statuses =
    query.status === undefined ? null : databaseStatusesFor(query.status);

  const search = query.search.trim();

  const rows = await scopedPlacementQuery(db, scopeResult.success)
    .with(
      (q) =>
        statuses !== null &&
        q.where((placement) => placement.status.in([...statuses]))
    )
    .with(
      (q) =>
        search !== "" &&
        q.where((placement) =>
          or(
            placement.company.some((company) =>
              company.registeredName.ilike(`%${search}%`)
            ),
            placement.student.some((student) =>
              or(
                student.name.ilike(`%${search}%`),
                student.studentProfile.some((profile) =>
                  profile.studentId.ilike(`%${search}%`)
                )
              )
            )
          )
        )
    )
    .orderBy((placement) => placement.confirmedAt.desc())
    .limit(100)
    .all();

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
