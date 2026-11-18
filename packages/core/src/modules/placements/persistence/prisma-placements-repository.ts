import { appendAuditRow } from "@catalyst-v2/core/audit";
import type { Database } from "@catalyst-v2/db";
import { UserRole } from "@catalyst-v2/db/generated";
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import type {
  AdviserOption,
  PlacementDetail,
  PlacementRow,
  PlacementsRepositoryShape,
  PlacementWrite,
} from "../application/ports/placements-repository";
import type {
  CompletionGuardResult,
  PlacementStatus,
} from "../domain/placement-policy";
import {
  canCompletePlacement,
  canEndPlacement,
  canMovePlacement,
  canReopenEvaluation,
} from "../domain/placement-policy";

type PlacementTransaction = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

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
  status: string;
  supervisorName: string | null;
  termId: string;
}

const toRow = (row: PlacementJoin, adviserName: string): PlacementRow => ({
  adviserId: row.adviserId,
  adviserName,
  companyName: row.company?.name ?? row.companyName,
  endsAt: row.endsAt.toISOString(),
  id: row.id,
  startsAt: row.startsAt.toISOString(),
  status: row.status as PlacementStatus,
  studentCode: row.profile.studentId,
});

const toDetail = (
  row: PlacementJoin,
  totals: { approvedHours: number },
  adviserName: string
): PlacementDetail => {
  if (row.companyId === null || row.courseHours === null) {
    throw databaseError(
      "The earlier placement record has no company or course target."
    );
  }

  return {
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
      courseHours: row.courseHours,
    },
  };
};

const legacyPlacement = { clearanceId: null };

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
): Promise<string> => {
  const adviser = await tx.user.findUnique({
    select: { name: true },
    where: { id: adviserId },
  });
  return adviser?.name ?? "Unknown adviser";
};

const adviserNamesFor = async (
  db: Pick<Database, "user">,
  adviserIds: string[]
): Promise<Map<string, string>> => {
  const advisers = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: [...new Set(adviserIds)] } },
  });
  return new Map(advisers.map((adviser) => [adviser.id, adviser.name]));
};

const approvedHoursFor = async (
  tx: Pick<Database, "weeklyReport">,
  placementId: string
): Promise<number> => {
  const total = await tx.weeklyReport.aggregate({
    _sum: { approvedHours: true },
    where: { placementId, status: "approved" },
  });
  return total._sum.approvedHours ?? 0;
};

const detailFor = async (
  tx: Pick<Database, "user" | "weeklyReport">,
  row: PlacementJoin
): Promise<PlacementDetail> =>
  toDetail(
    row,
    { approvedHours: await approvedHoursFor(tx, row.id) },
    await adviserNameFor(tx, row.adviserId)
  );

const guardMetadata = (guard: CompletionGuardResult) => ({
  adviserEvaluationId: guard.adviserEvaluationId,
  approvedHours: guard.approvedHours,
  courseHours: guard.courseHours,
  employerEvaluationId: guard.employerEvaluationId,
  hoursMet: guard.hoursMet,
  passed: guard.passed,
});

export const createPrismaPlacementsRepository = (
  db: Database
): PlacementsRepositoryShape => {
  /** The transaction body returns a tag. The tag becomes the module error. */
  const write = <A>(
    run: (tx: PlacementTransaction) => Promise<PlacementWrite<A>>
  ): Effect.Effect<PlacementWrite<A>, ReturnType<typeof databaseError>> =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not write the placement.");
      },
      try: () => db.$transaction(run),
    });

  return {
    endPlacement: (input) =>
      write<PlacementDetail>(async (tx) => {
        const current = await tx.placement.findUnique({
          include,
          where: { AND: legacyPlacement, id: input.placementId },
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
        return { value: await detailFor(tx, updated) };
      }),

    getPlacement: (id) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the placement."),
        try: () =>
          db.$transaction(async (tx) => {
            const row = await tx.placement.findUnique({
              include,
              where: { AND: legacyPlacement, id },
            });
            return row ? detailFor(tx, row) : null;
          }),
      }),

    listAdvisers: () =>
      Effect.tryPromise({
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
          const rows = await db.placement.findMany({
            include,
            orderBy: { createdAt: "desc" },
            take: 100,
            where: {
              ...legacyPlacement,
              ...(query.status ? { status: query.status } : {}),
              ...(query.search.trim()
                ? {
                    OR: [
                      {
                        company: {
                          name: {
                            contains: query.search.trim(),
                            mode: "insensitive",
                          },
                        },
                      },
                      {
                        profile: {
                          studentId: {
                            contains: query.search.trim(),
                            mode: "insensitive",
                          },
                        },
                      },
                    ],
                  }
                : {}),
            },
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

    movePlacement: (input) =>
      write<PlacementDetail>(async (tx) => {
        const current = await tx.placement.findUnique({
          include,
          where: { AND: legacyPlacement, id: input.placementId },
        });
        if (!current) {
          return { failure: "not_found" };
        }
        if (!canMovePlacement(current.status)) {
          return { failure: "state_blocked" };
        }
        const updated = await tx.placement.update({
          data: { adviserId: input.adviserId },
          include,
          where: { id: input.placementId },
        });
        await appendAuditRow(tx, {
          action: "placement.move",
          actorId: input.actorId,
          actorRole: "admin",
          metadata: {
            fromAdviserId: current.adviserId,
            toAdviserId: input.adviserId,
          },
          outcome: "done",
          reason: input.reason,
          targetId: input.placementId,
          targetType: "placement",
        });
        return { value: await detailFor(tx, updated) };
      }),

    overrideCompletion: (input) =>
      write<PlacementDetail>(async (tx) => {
        const current = await tx.placement.findUnique({
          include,
          where: { AND: legacyPlacement, id: input.placementId },
        });
        if (!current) {
          return { failure: "not_found" };
        }
        if (!canCompletePlacement(current.status)) {
          return { failure: "state_blocked" };
        }
        const confirmedAt = { approvedHours: input.guard.approvedHours };
        const completion = current.completion
          ? await tx.completion.update({
              data: { ...confirmedAt, status: "completed" },
              where: { placementId: input.placementId },
            })
          : await tx.completion.create({
              data: {
                ...confirmedAt,
                placementId: input.placementId,
                status: "completed",
              },
            });
        await tx.placement.update({
          data: { status: "completed" },
          where: { id: input.placementId },
        });
        await appendAuditRow(tx, {
          action: "completion.override",
          actorId: input.actorId,
          actorRole: "admin",
          metadata: {
            ...guardMetadata(input.guard),
            placementId: input.placementId,
          },
          outcome: "done",
          reason: input.reason,
          targetId: completion.id,
          targetType: "completion",
        });
        const updated = await tx.placement.findUnique({
          include,
          where: { id: input.placementId },
        });
        return updated
          ? { value: await detailFor(tx, updated) }
          : { failure: "not_found" };
      }),

    reopenEvaluation: (input) =>
      write<{ evaluationId: string; status: string }>(async (tx) => {
        const current = await tx.evaluation.findUnique({
          where: { id: input.evaluationId, placement: legacyPlacement },
        });
        if (!current) {
          return { failure: "not_found" };
        }
        if (!canReopenEvaluation(current.status)) {
          return { failure: "state_blocked" };
        }
        const updated = await tx.evaluation.update({
          data: {
            reopenReason: input.reason,
            reopenedAt: new Date(),
            reopenedById: input.actorId,
            status: "reopened",
          },
          where: { id: input.evaluationId },
        });
        await appendAuditRow(tx, {
          action: "evaluation.reopen",
          actorId: input.actorId,
          actorRole: "admin",
          outcome: "done",
          reason: input.reason,
          targetId: input.evaluationId,
          targetType: "evaluation",
        });
        return { value: { evaluationId: updated.id, status: updated.status } };
      }),
  };
};
