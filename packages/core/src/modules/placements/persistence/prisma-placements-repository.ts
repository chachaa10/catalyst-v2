import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import type {
  PlacementDetail,
  PlacementRow,
  PlacementsRepositoryShape,
} from "../application/ports/placements-repository";
import type { PlacementStatus } from "../domain/placement-policy";

interface PlacementJoin {
  adviserId: string;
  company: { name: string } | null;
  companyId: string | null;
  companyName: string;
  completion: { status: string } | null;
  courseMinutes: number | null;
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
  totals: { approvedMinutes: number },
  adviserName: string
): PlacementDetail => {
  if (row.companyId === null || row.courseMinutes === null) {
    throw databaseError(
      "The earlier placement record has no company or course target."
    );
  }

  return {
    ...toRow(row, adviserName),
    companyId: row.companyId,
    completionStatus: row.completion?.status ?? "pending",
    employerConfirmed:
      row.completion !== null && row.completion.status !== "pending",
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
      approvedMinutes: totals.approvedMinutes,
      courseMinutes: row.courseMinutes,
    },
  };
};

const legacyPlacement = { clearanceId: null };

const include = {
  company: { select: { name: true } },
  completion: { select: { status: true } },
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

const approvedMinutesFor = async (
  tx: Pick<Database, "weeklyReport">,
  placementId: string
): Promise<number> => {
  const total = await tx.weeklyReport.aggregate({
    _sum: { approvedMinutes: true },
    where: { placementId, status: "approved" },
  });
  return total._sum.approvedMinutes ?? 0;
};

export const createPrismaPlacementsRepository = (
  db: Database
): PlacementsRepositoryShape => ({
  endPlacement: (input: {
    actorId: string;
    placementId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not end the placement.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.placement.findUnique({
            include,
            where: { AND: legacyPlacement, id: input.placementId },
          });
          if (!current) {
            throw notFoundError("Placement not found.");
          }
          if (current.status !== "active") {
            throw conflictError("Only an active placement can end.");
          }
          const updated = await tx.placement.update({
            data: {
              endReason: input.reason,
              endedAt: new Date(),
              endedById: input.actorId,
              status: "ended",
            },
            include,
            where: { id: input.placementId },
          });
          await tx.auditEvent.create({
            data: {
              action: "placement.ended",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason,
              targetId: input.placementId,
              targetType: "placement",
            },
          });
          return toDetail(
            updated,
            {
              approvedMinutes: await approvedMinutesFor(tx, input.placementId),
            },
            await adviserNameFor(tx, updated.adviserId)
          );
        }),
    }),

  getPlacement: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the placement."),
      try: () =>
        db.$transaction(async (tx) => {
          const row = await tx.placement.findUnique({
            include,
            where: { AND: legacyPlacement, id },
          });
          if (!row) {
            return null;
          }
          return toDetail(
            row,
            {
              approvedMinutes: await approvedMinutesFor(tx, id),
            },
            await adviserNameFor(tx, row.adviserId)
          );
        }),
    }),

  listPlacements: (query: { search: string; status?: PlacementStatus }) =>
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

  overrideCompletion: (input: {
    actorId: string;
    placementId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not override completion.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.placement.findUnique({
            include: {
              completion: true,
              evaluations: {
                select: { evaluatorRole: true, status: true },
              },
            },
            where: { AND: legacyPlacement, id: input.placementId },
          });
          if (!current) {
            throw notFoundError("Placement not found.");
          }
          const employerDone = current.evaluations.some(
            (evaluation) =>
              evaluation.evaluatorRole === "employer" &&
              evaluation.status === "submitted"
          );
          if (!employerDone) {
            throw conflictError(
              "Completion needs an employer evaluation first."
            );
          }
          const { completion } = current;
          await (completion
            ? tx.completion.update({
                data: {
                  adviserConfirmedAt: new Date(),
                  adviserConfirmedById: input.actorId,
                  status: "completed",
                },
                where: { placementId: input.placementId },
              })
            : tx.completion.create({
                data: {
                  adviserConfirmedAt: new Date(),
                  adviserConfirmedById: input.actorId,
                  employerConfirmedAt: new Date(),
                  employerConfirmedById: input.actorId,
                  placementId: input.placementId,
                  status: "completed",
                },
              }));
          await tx.placement.update({
            data: { status: "completed" },
            where: { id: input.placementId },
          });
          await tx.auditEvent.create({
            data: {
              action: "placement.completion_overridden",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason,
              targetId: input.placementId,
              targetType: "placement",
            },
          });
          const updated = await tx.placement.findUnique({
            include,
            where: { id: input.placementId },
          });
          if (!updated) {
            throw notFoundError("Placement not found.");
          }
          return toDetail(
            updated,
            {
              approvedMinutes: await approvedMinutesFor(tx, input.placementId),
            },
            await adviserNameFor(tx, updated.adviserId)
          );
        }),
    }),

  reopenEvaluation: (input: {
    actorId: string;
    evaluationId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not reopen the evaluation.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.evaluation.findUnique({
            where: { id: input.evaluationId, placement: legacyPlacement },
          });
          if (!current) {
            throw notFoundError("Evaluation not found.");
          }
          if (current.status !== "submitted") {
            throw conflictError("Only a submitted evaluation can reopen.");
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
          await tx.auditEvent.create({
            data: {
              action: "placement.evaluation_reopened",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason,
              targetId: input.evaluationId,
              targetType: "evaluation",
            },
          });
          return { evaluationId: updated.id, status: updated.status };
        }),
    }),
});
