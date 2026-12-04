import { appendAuditRow } from "@catalyst-v2/core/audit";
import type { Database } from "@catalyst-v2/db";
import { UserRole } from "@catalyst-v2/db/generated";
import type {
  AdviserOption,
  PlacementDetail,
  PlacementEnd,
  PlacementRow,
  PlacementsRepository as PlacementsRepositoryKey,
  PlacementViewer,
  PlacementWrite,
} from "@core/modules/placements/application/ports/placements-repository";
import type { PlacementStatus } from "@core/modules/placements/domain/placement-policy";
import { canEndPlacement } from "@core/modules/placements/domain/placement-policy";
import { databaseError } from "@core/shared/errors";
import type { Context } from "effect";
import { Effect } from "effect";

type PlacementsRepositoryPort =
  typeof PlacementsRepositoryKey extends Context.Key<
    infer _Identifier,
    infer Service
  >
    ? Service
    : never;

type PlacementTransaction = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

interface PlacementWhere {
  adviserId?: string;
  companyId?: string;
  OR?: {
    company?: { name?: { contains: string; mode: "insensitive" } };
    profile?: { studentId?: { contains: string; mode: "insensitive" } };
  }[];
  profile?: { userId: string };
  status?: PlacementStatus;
}

interface PlacementJoin {
  adviserId: string;
  company: { name: string } | null;
  companyId: string | null;
  companyName: string;
  completion: {
    employerConfirmedAt: Date | null;
    id: string;
    status: string;
  } | null;
  courseHours: number | null;
  endsAt: Date;
  evaluations: { evaluatorRole: string; id: string; status: string }[];
  id: string;
  profile: { studentId: string };
  profileId: string;
  programId: string;
  sectionCourseId: string;
  startsAt: Date;
  status: PlacementStatus;
  supervisorName: string | null;
  termId: string;
}

const toRow = (row: PlacementJoin, adviserName: string) =>
  ({
    adviserId: row.adviserId,
    adviserName,
    companyName: row.company?.name ?? row.companyName,
    endsAt: row.endsAt.toISOString(),
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    status: row.status,
    studentCode: row.profile.studentId,
  }) satisfies PlacementRow;

const toDetail = (
  row: PlacementJoin,
  totals: { approvedHours: number },
  adviserName: string
) =>
  ({
    ...toRow(row, adviserName),
    companyId: row.companyId,
    completionId: row.completion?.id ?? null,
    completionStatus: row.completion?.status ?? "pending",
    employerConfirmed:
      row.completion !== null && row.completion.employerConfirmedAt !== null,
    evaluations: row.evaluations.map((evaluation) => ({
      evaluatorRole: evaluation.evaluatorRole,
      id: evaluation.id,
      status: evaluation.status,
    })),
    profileId: row.profileId,
    programId: row.programId,
    sectionCourseId: row.sectionCourseId,
    supervisorName: row.supervisorName,
    termId: row.termId,
    totals: {
      approvedHours: totals.approvedHours,
      courseHours: row.courseHours ?? 0,
    },
  }) satisfies PlacementDetail;

const include = {
  company: { select: { name: true } },
  completion: {
    select: { employerConfirmedAt: true, id: true, status: true },
  },
  evaluations: {
    select: { evaluatorRole: true, id: true, status: true },
  },
  profile: { select: { studentId: true } },
};

const adviserNameFor = async (
  tx: Pick<Database, "user">,
  adviserId: string
) => {
  const adviser = await tx.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });

  return adviser?.name ?? "Unknown adviser";
};

const adviserNamesFor = async (
  db: Pick<Database, "user">,
  adviserIds: string[]
) => {
  const advisers = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: [...new Set(adviserIds)] } },
  });

  return new Map(advisers.map((adviser) => [adviser.id, adviser.name]));
};

const approvedHoursFor = async (
  tx: Pick<Database, "weeklyReport">,
  placementId: string
) => {
  const total = await tx.weeklyReport.aggregate({
    _sum: { approvedHours: true },
    where: { placementId, status: "approved" },
  });

  return total._sum.approvedHours ?? 0;
};

const scopeFor = (viewer: PlacementViewer) => {
  if (viewer.role === "student") {
    return { profile: { userId: viewer.userId } };
  }

  if (viewer.role === "adviser") {
    return { adviserId: viewer.userId };
  }

  if (viewer.role === "employer") {
    return { companyId: viewer.companyId ?? "__no_company__" };
  }

  return {};
};

const detailFor = async (
  tx: Pick<Database, "user" | "weeklyReport">,
  row: PlacementJoin
) =>
  toDetail(
    row,
    { approvedHours: await approvedHoursFor(tx, row.id) },
    await adviserNameFor(tx, row.adviserId)
  );

export const createPrismaPlacementsRepository = (db: Database) => {
  const write = <A>(
    run: (tx: PlacementTransaction) => Promise<PlacementWrite<A>>
  ) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }

        return databaseError("Could not write the placement.");
      },
      try: async () => await db.$transaction(run),
    }) satisfies Effect.Effect<
      PlacementWrite<A>,
      ReturnType<typeof databaseError>
    >;

  return {
    endPlacement: (input) =>
      write<PlacementEnd>(async (tx) => {
        const current = await tx.placement.findUnique({
          include,
          where: { id: input.placementId },
        });

        if (!current) {
          return { failure: "not_found" };
        }

        if (!canEndPlacement(current.status)) {
          return { failure: "state_blocked" };
        }

        const updated = await tx.placement.update({
          data: {
            endedAt: input.effectiveDate,
            endedById: input.actorId,
            endedReason: input.reason,
            status: "ended",
          },
          include,
          where: { id: input.placementId },
        });

        await appendAuditRow(tx, {
          action: "placement.end",
          actorId: input.actorId,
          actorRole: "admin",
          metadata: { effectiveDate: input.effectiveDate.toISOString() },
          outcome: "done",
          reason: input.reason,
          targetId: input.placementId,
          targetType: "placement",
        });

        return {
          value: {
            endedAt:
              updated.endedAt?.toISOString() ??
              input.effectiveDate.toISOString(),
            endedReason: updated.endedReason ?? input.reason,
            id: updated.id,
            status: updated.status,
          },
        };
      }),

    getPlacement: (id, viewer) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the placement."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const row = await tx.placement.findFirst({
              include,
              where: { ...scopeFor(viewer), id },
            });

            return row ? await detailFor(tx, row) : null;
          }),
      }),

    listAdvisers: Effect.tryPromise({
      catch: () => databaseError("Could not read the advisers."),
      try: async () => {
        const rows = await db.userRoleAssignment.findMany({
          orderBy: { grantedAt: "desc" },
          select: { user: { select: { id: true, name: true } } },
          where: {
            revokedAt: null,
            role: UserRole.ADVISER,
            user: { deactivatedAt: null },
          },
        });

        const byId = new Map<string, AdviserOption>(
          rows.map((row) => [row.user.id, row.user])
        );

        return [...byId.values()].toSorted((left, right) =>
          left.name.localeCompare(right.name)
        );
      },
    }),

    listPlacements: (query) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read placements."),
        try: async () => {
          const where: PlacementWhere = { ...scopeFor(query.viewer) };

          if (query.status) {
            where.status = query.status;
          }

          const search = query.search.trim();

          if (search !== "") {
            where.OR = [
              {
                company: {
                  name: { contains: search, mode: "insensitive" },
                },
              },
              {
                profile: {
                  studentId: { contains: search, mode: "insensitive" },
                },
              },
            ];
          }

          const rows = await db.placement.findMany({
            include,
            orderBy: { createdAt: "desc" },
            take: 100,
            where,
          });

          const adviserNames = await adviserNamesFor(
            db,
            rows.map((row) => row.adviserId)
          );

          return rows.map((row) =>
            toRow(row, adviserNames.get(row.adviserId) ?? "Unknown adviser")
          );
        },
      }),
  } satisfies PlacementsRepositoryPort;
};
