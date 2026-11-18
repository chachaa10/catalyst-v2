import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  AuditorOption,
  VerificationCaseDetail,
  VerificationCaseRow,
  VerificationRepositoryShape,
} from "../application/ports/verification-repository";
import type { VerificationStatus } from "../domain/case-policy";
import {
  canAssignCase,
  canReopenCase,
  caseAgeDays,
} from "../domain/case-policy";

const caseInclude = {
  company: { select: { name: true } },
  program: { select: { code: true } },
  term: { select: { code: true } },
} as const;

interface CaseRecord {
  auditorId: string | null;
  company: { name: string };
  companyId: string;
  createdAt: Date;
  decidedAt: Date | null;
  decisionReason: string | null;
  id: string;
  program: { code: string };
  programId: string;
  reopenedAt: Date | null;
  reopenedById: string | null;
  status: string;
  submittedAt: Date | null;
  term: { code: string };
  termId: string;
}

const toRow = (
  row: CaseRecord,
  now: Date,
  auditorNames: ReadonlyMap<string, string>
): VerificationCaseRow => {
  const { submittedAt } = row;
  return {
    ageDays: caseAgeDays(submittedAt ?? row.createdAt, now),
    auditorId: row.auditorId,
    auditorName: row.auditorId
      ? (auditorNames.get(row.auditorId) ?? null)
      : null,
    companyId: row.companyId,
    companyName: row.company.name,
    decisionDate: row.decidedAt?.toISOString() ?? null,
    id: row.id,
    programCode: row.program.code,
    status: row.status as VerificationStatus,
    submittedAt: submittedAt?.toISOString() ?? null,
    termCode: row.term.code,
  };
};

const toDetail = (
  row: CaseRecord,
  now: Date,
  auditorNames: ReadonlyMap<string, string>
): VerificationCaseDetail => ({
  ...toRow(row, now, auditorNames),
  decisionReason: row.decisionReason,
  programId: row.programId,
  reopenedAt: row.reopenedAt?.toISOString() ?? null,
  reopenedById: row.reopenedById,
  termId: row.termId,
});

/** The case rows show the auditor name, so one query covers each distinct id. */
const readAuditorNames = async (
  client: Pick<Database, "user">,
  ids: readonly (string | null)[]
): Promise<Map<string, string>> => {
  const userIds = [...new Set(ids.filter((id): id is string => id !== null))];
  if (userIds.length === 0) {
    return new Map();
  }
  const rows = await client.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: userIds } },
  });
  return new Map(rows.map((row) => [row.id, row.name]));
};

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

/** The case must hold the status that allows the action. */
const requireStatus = (allowed: boolean, message: string): void => {
  if (!allowed) {
    throw conflictError(message);
  }
};

export const createPrismaVerificationRepository = (
  db: Database
): VerificationRepositoryShape => ({
  assignCase: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    caseId: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not assign the case."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.verificationCase.findUnique({
            include: caseInclude,
            where: { id: input.caseId },
          });
          if (!current) {
            throw notFoundError("Case not found.");
          }
          requireStatus(
            canAssignCase(current.status as VerificationStatus),
            "The case is not submitted."
          );
          if (current.auditorId) {
            throw conflictError("The case already holds an auditor.");
          }
          const updated = await tx.verificationCase.update({
            data: { auditorId: input.auditorId },
            include: caseInclude,
            where: { id: input.caseId },
          });
          await appendAuditRow(tx, {
            action: "case.assign",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { auditorId: input.auditorId },
            outcome: "done",
            targetId: updated.id,
            targetType: "case",
          });
          const names = await readAuditorNames(tx, [updated.auditorId]);
          return toDetail(updated, new Date(), names);
        }),
    }),

  closeCasesForTerm: (termId: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not close the cases."),
      try: () =>
        db.$transaction(async (tx) => {
          const cases = await tx.verificationCase.findMany({
            orderBy: { createdAt: "asc" },
            select: { id: true },
            where: {
              status: { in: ["draft", "submitted"] },
              termId,
            },
          });
          if (cases.length === 0) {
            return 0;
          }
          await tx.verificationCase.updateMany({
            data: { status: "closed_unapproved" },
            where: { id: { in: cases.map((row) => row.id) } },
          });
          await Promise.all(
            cases.map((row) =>
              appendAuditRow(tx, {
                action: "case.close",
                actorId: null,
                actorRole: null,
                outcome: "done",
                reason: "The term ended before the decision.",
                targetId: row.id,
                targetType: "case",
              })
            )
          );
          return cases.length;
        }),
    }),

  getCase: (input: { auditorId?: string }, id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the case."),
      try: async () => {
        const row = await db.verificationCase.findFirst({
          include: caseInclude,
          where: {
            id,
            ...(input.auditorId ? { auditorId: input.auditorId } : {}),
          },
        });
        if (row === null) {
          return null;
        }
        const names = await readAuditorNames(db, [row.auditorId]);
        return toDetail(row, new Date(), names);
      },
    }),

  listAuditors: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the auditor accounts."),
      try: () =>
        db.user.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
          where: {
            roleAssignments: {
              some: { revokedAt: null, role: "AUDITOR", status: "ACTIVE" },
            },
            state: "active",
          },
        }),
    }) satisfies Effect.Effect<AuditorOption[], AppError>,

  listCases: (query: {
    auditorId?: string;
    search: string;
    status?: VerificationStatus;
  }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read cases."),
      try: async () => {
        const rows = await db.verificationCase.findMany({
          include: caseInclude,
          orderBy: { createdAt: "desc" },
          take: 100,
          where: {
            ...(query.auditorId ? { auditorId: query.auditorId } : {}),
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
                      program: {
                        code: {
                          contains: query.search.trim(),
                          mode: "insensitive",
                        },
                      },
                    },
                    {
                      term: {
                        code: {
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
        const now = new Date();
        const names = await readAuditorNames(
          db,
          rows.map((row) => row.auditorId)
        );
        return rows.map((row) => toRow(row, now, names));
      },
    }),

  reassignCase: (input: {
    actorId: string;
    actorRole: string;
    auditorId: string;
    caseId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not reassign the case."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.verificationCase.findUnique({
            include: caseInclude,
            where: { id: input.caseId },
          });
          if (!current) {
            throw notFoundError("Case not found.");
          }
          requireStatus(
            canAssignCase(current.status as VerificationStatus),
            "The case is not submitted."
          );
          if (!current.auditorId) {
            throw conflictError("The case holds no auditor. Assign one.");
          }
          if (current.auditorId === input.auditorId) {
            throw conflictError("The case already holds this auditor.");
          }
          const fromAuditorId = current.auditorId;
          const updated = await tx.verificationCase.update({
            data: { auditorId: input.auditorId },
            include: caseInclude,
            where: { id: input.caseId },
          });
          await appendAuditRow(tx, {
            action: "case.reassign",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { fromAuditorId, toAuditorId: input.auditorId },
            outcome: "done",
            reason: input.reason,
            targetId: updated.id,
            targetType: "case",
          });
          const names = await readAuditorNames(tx, [updated.auditorId]);
          return toDetail(updated, new Date(), names);
        }),
    }),

  reopenCase: (input: {
    actorId: string;
    actorRole: string;
    caseId: string;
    reason: string;
  }) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not reopen the case."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.verificationCase.findUnique({
            include: caseInclude,
            where: { id: input.caseId },
          });
          if (!current) {
            throw notFoundError("Case not found.");
          }
          requireStatus(
            canReopenCase(current.status as VerificationStatus),
            "The case is not rejected."
          );
          const updated = await tx.verificationCase.update({
            data: {
              reopenedAt: new Date(),
              reopenedById: input.actorId,
              status: "submitted",
            },
            include: caseInclude,
            where: { id: input.caseId },
          });
          await appendAuditRow(tx, {
            action: "case.reopen",
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: "done",
            reason: input.reason,
            targetId: updated.id,
            targetType: "case",
          });
          const names = await readAuditorNames(tx, [updated.auditorId]);
          return toDetail(updated, new Date(), names);
        }),
    }),
});
