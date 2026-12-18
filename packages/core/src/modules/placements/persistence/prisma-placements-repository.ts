import type { Database } from "@catalyst-v2/db";
import type {
  PlacementStatus as DbPlacementStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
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
import { AppError, databaseError } from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

type PlacementsRepositoryPort = typeof PlacementsRepositoryKey.Service;

type PlacementTransaction = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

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

const startsAtOf = (row: PlacementRecord) =>
  (row.officialStartDate ?? row.confirmedAt).toISOString();

const endsAtOf = (row: PlacementRecord) =>
  (
    row.officialCompletionDate ??
    row.completedAt ??
    row.endedAt ??
    row.confirmedAt
  ).toISOString();

const toRow: (row: PlacementRecord, adviserName: string) => PlacementRow = (
  row,
  adviserName
) => ({
  adviserId: row.adviserId === null ? "" : String(row.adviserId),
  adviserName,
  companyName: row.company.registeredName,
  endsAt: endsAtOf(row),
  id: row.slug,
  startsAt: startsAtOf(row),
  status: placementStatusToDomain(row.status),
  studentCode: row.student.studentProfile?.studentId ?? "",
});

const approvedMinutesFor = async (client: Client, placementId: bigint) => {
  const rows = await client.timeRecord.findMany({
    select: { renderedMinutes: true },
    where: { placementId, status: "approved" },
  });

  return rows.reduce((total, row) => total + (row.renderedMinutes ?? 0), 0);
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
      return assignment.slug;
    }
  }

  return row.section?.slug ?? "";
};

const toDetail = async (
  client: Client,
  row: PlacementRecord,
  adviserName: string
) => {
  const domainStatus = placementStatusToDomain(row.status);

  return {
    ...toRow(row, adviserName),
    companyId: row.company.slug,
    completionId: null,
    completionStatus: domainStatus === "completed" ? "completed" : "pending",
    employerConfirmed: false,
    evaluations: [],
    profileId: String(row.studentId),
    programId: row.program.slug,
    sectionCourseId: await sectionCourseIdFor(client, row),
    supervisorName: row.supervisorName,
    termId: row.enrollment?.term.slug ?? row.section?.term.slug ?? "",
    totals: {
      approvedHours: (await approvedMinutesFor(client, row.id)) / 60,
      courseHours: row.requiredHoursSnapshot,
    },
  };
};

const adviserNamesFor = async (client: Client, adviserIds: bigint[]) => {
  const ids = [...new Set(adviserIds)];

  if (ids.length === 0) {
    return new Map<bigint, string>();
  }

  const advisers = await client.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: ids } },
  });

  return new Map(advisers.map((adviser) => [adviser.id, adviser.name]));
};

const companyScopeFor = async (db: Database, companyId: string | null) => {
  if (companyId === null || companyId === "") {
    return { id: -1n };
  }

  const company = await db.company.findFirst({
    select: { id: true },
    where: { slug: companyId },
  });

  return company === null ? { id: -1n } : { companyId: company.id };
};

const scopeFor = async (db: Database, viewer: PlacementViewer) => {
  const userId = toBigIntId(viewer.userId);

  if (viewer.role === "student") {
    return userId === null ? { id: -1n } : { studentId: userId };
  }

  if (viewer.role === "adviser") {
    return userId === null ? { id: -1n } : { adviserId: userId };
  }

  if (viewer.role === "employer") {
    return await companyScopeFor(db, viewer.companyId);
  }

  return {};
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
) => Promise<PlacementWrite<PlacementEnd>> = async (tx, input) => {
  const current = await tx.placement.findFirst({
    select: { endedAt: true, endReason: true, slug: true, status: true },
    where: { slug: input.placementId },
  });

  if (current === null) {
    return { failure: "not_found" };
  }

  if (!canEndPlacement(placementStatusToDomain(current.status))) {
    return { failure: "state_blocked" };
  }

  const updated = await tx.placement.update({
    data: {
      endedAt: input.effectiveDate,
      endReason: input.reason,
      status: "terminated",
    },
    select: { endedAt: true, endReason: true, slug: true },
    where: { slug: current.slug },
  });

  await appendAuditRow(tx, {
    action: "placement.end",
    actorId: input.actorId,
    actorRole: "admin",
    metadata: { effectiveDate: input.effectiveDate.toISOString() },
    outcome: "done",
    reason: input.reason,
    targetId: updated.slug,
    targetType: "placement",
  });

  return {
    value: {
      endedAt:
        updated.endedAt?.toISOString() ?? input.effectiveDate.toISOString(),
      endedReason: updated.endReason ?? input.reason,
      id: updated.slug,
      status: "ended",
    },
  };
};

const getPlacementFor = async (
  db: Database,
  id: string,
  viewer: PlacementViewer
) =>
  await db.$transaction(async (tx) => {
    const scope = await scopeFor(db, viewer);

    const row = await tx.placement.findFirst({
      select: placementSelect,
      where: { ...scope, slug: id },
    });

    if (row === null) {
      return null;
    }

    const names = await adviserNamesFor(
      tx,
      row.adviserId === null ? [] : [row.adviserId]
    );

    return await toDetail(
      tx,
      row,
      row.adviserId === null
        ? "Unknown adviser"
        : (names.get(row.adviserId) ?? "Unknown adviser")
    );
  });

const listAdvisersFor = async (db: Database) => {
  const rows = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    where: { archivedAt: null, role: "adviser", status: "active" },
  });

  const byId = new Map<string, AdviserOption>(
    rows.map((row) => [String(row.id), { id: String(row.id), name: row.name }])
  );

  return [...byId.values()].toSorted((left, right) =>
    left.name.localeCompare(right.name)
  );
};

interface ListPlacementsQuery {
  search: string;
  status?: PlacementStatus;
  viewer: PlacementViewer;
}

const listPlacementsFor = async (db: Database, query: ListPlacementsQuery) => {
  const scope = await scopeFor(db, query.viewer);
  const where: Prisma.PlacementWhereInput = { ...scope };

  if (query.status !== undefined) {
    where.status = { in: databaseStatusesFor(query.status) };
  }

  const search = query.search.trim();

  if (search !== "") {
    where.OR = [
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
    ];
  }

  const rows = await db.placement.findMany({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    take: 100,
    where,
  });

  const adviserNames = await adviserNamesFor(
    db,
    rows.flatMap((row) => (row.adviserId === null ? [] : [row.adviserId]))
  );

  return rows.map((row) =>
    toRow(
      row,
      row.adviserId === null
        ? "Unknown adviser"
        : (adviserNames.get(row.adviserId) ?? "Unknown adviser")
    )
  );
};

export const createPrismaPlacementsRepository = (db: Database) =>
  ({
    endPlacement: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not write the placement."),
        try: async () =>
          await db.$transaction(async (tx) => await endPlacementTx(tx, input)),
      }),

    getPlacement: (id, viewer) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not read the placement."),
        try: async () => await getPlacementFor(db, id, viewer),
      }),

    listAdvisers: Effect.tryPromise({
      catch: () => databaseError("Could not read the advisers."),
      try: async () => await listAdvisersFor(db),
    }),

    listPlacements: (query) =>
      Effect.tryPromise({
        catch: (cause) =>
          cause instanceof AppError
            ? cause
            : databaseError("Could not read placements."),
        try: async () => await listPlacementsFor(db, query),
      }),
  }) satisfies PlacementsRepositoryPort;
