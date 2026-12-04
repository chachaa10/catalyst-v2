import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  AuditorOption,
  VerificationCaseDetail,
  VerificationCaseRow,
  VerificationRepository as VerificationRepositoryKey,
} from "@core/modules/verification/application/ports/verification-repository";
import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import {
  canAssignCase,
  canReopenCase,
  caseAgeDays,
} from "@core/modules/verification/domain/case-policy";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
} from "@core/shared/errors";
import type { Context } from "effect";
import { DateTime, Effect } from "effect";

type VerificationRepositoryPort =
  typeof VerificationRepositoryKey extends Context.Key<
    infer _Identifier,
    infer Service
  >
    ? Service
    : never;

const statusOf = (value: string) => {
  if (
    value === "draft" ||
    value === "submitted" ||
    value === "approved" ||
    value === "rejected" ||
    value === "closed_unapproved"
  ) {
    return value;
  }

  return "draft";
};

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
) => {
  const { submittedAt } = row;

  return {
    ageDays: caseAgeDays(submittedAt ?? row.createdAt, now),
    auditorId: row.auditorId,
    auditorName:
      row.auditorId === null || row.auditorId === ""
        ? null
        : (auditorNames.get(row.auditorId) ?? null),
    companyId: row.companyId,
    companyName: row.company.name,
    decisionDate: row.decidedAt?.toISOString() ?? null,
    id: row.id,
    programCode: row.program.code,
    status: statusOf(row.status),
    submittedAt: submittedAt?.toISOString() ?? null,
    termCode: row.term.code,
  } satisfies VerificationCaseRow;
};

const toDetail = (
  row: CaseRecord,
  now: Date,
  auditorNames: ReadonlyMap<string, string>
) =>
  ({
    ...toRow(row, now, auditorNames),
    decisionReason: row.decisionReason,
    programId: row.programId,
    reopenedAt: row.reopenedAt?.toISOString() ?? null,
    reopenedById: row.reopenedById,
    termId: row.termId,
  }) satisfies VerificationCaseDetail;

const readAuditorNames = async (
  client: Pick<Database, "user">,
  ids: readonly (string | null)[]
) => {
  const userIds = [...new Set(ids.filter((id): id is string => id !== null))];

  if (userIds.length === 0) {
    return new Map<string, string>();
  }

  const rows = await client.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: userIds } },
  });

  return new Map(rows.map((row) => [row.id, row.name]));
};

class RepositoryFailureError extends Error {
  readonly failure: AppError;

  constructor(failure: AppError) {
    super("Repository failure.");
    this.name = "RepositoryFailureError";
    this.failure = failure;
  }
}

const failWith: (failure: AppError) => never = (failure) => {
  throw new RepositoryFailureError(failure);
};

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof RepositoryFailureError) {
    return cause.failure;
  }

  return cause instanceof AppError ? cause : databaseError(fallback);
};

const requireStatus = (allowed: boolean, message: string) => {
  if (!allowed) {
    failWith(conflictError(message));
  }
};

interface CaseWhere {
  auditorId?: string;
  id?: string;
}

interface CaseListQuery {
  auditorId?: string;
  search: string;
  status?: VerificationStatus;
}

interface CaseListWhere {
  auditorId?: string;
  OR?: {
    company?: { name?: { contains: string; mode: "insensitive" } };
    program?: { code?: { contains: string; mode: "insensitive" } };
    term?: { code?: { contains: string; mode: "insensitive" } };
  }[];
  status?: VerificationStatus;
}

const caseWhereFor = (input: { auditorId?: string }, id: string) => {
  const where: CaseWhere = { id };

  if (input.auditorId !== undefined && input.auditorId !== "") {
    where.auditorId = input.auditorId;
  }

  return where;
};

const caseListWhereFor = (query: CaseListQuery) => {
  const where: CaseListWhere = {};

  if (query.auditorId !== undefined && query.auditorId !== "") {
    where.auditorId = query.auditorId;
  }

  if (query.status) {
    where.status = query.status;
  }

  const search = query.search.trim();

  if (search !== "") {
    where.OR = [
      { company: { name: { contains: search, mode: "insensitive" } } },
      { program: { code: { contains: search, mode: "insensitive" } } },
      { term: { code: { contains: search, mode: "insensitive" } } },
    ];
  }

  return where;
};

export const createPrismaVerificationRepository = (db: Database) =>
  ({
    assignCase: (input: {
      actorId: string;
      actorRole: string;
      auditorId: string;
      caseId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not assign the case."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.verificationCase.findUnique({
              include: caseInclude,
              where: { id: input.caseId },
            });

            if (!current) {
              failWith(notFoundError("Case not found."));
            }

            requireStatus(
              canAssignCase(current.status),
              "The case is not submitted."
            );

            if (current.auditorId !== null && current.auditorId !== "") {
              failWith(conflictError("The case already holds an auditor."));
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
        try: async () =>
          await db.$transaction(async (tx) => {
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
              cases.map(async (row) => {
                await appendAuditRow(tx, {
                  action: "case.close",
                  actorId: null,
                  actorRole: null,
                  outcome: "done",
                  reason: "The term ended before the decision.",
                  targetId: row.id,
                  targetType: "case",
                });
              })
            );

            return cases.length;
          }),
      }),

    getCase: (input: { auditorId?: string }, id: string) =>
      Effect.gen(function* getCaseEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => databaseError("Could not read the case."),
          try: async () => {
            const row = await db.verificationCase.findFirst({
              include: caseInclude,
              where: caseWhereFor(input, id),
            });

            if (row === null) {
              return null;
            }

            const names = await readAuditorNames(db, [row.auditorId]);

            return toDetail(row, now, names);
          },
        });
      }),

    listAuditors: Effect.tryPromise({
      catch: () => databaseError("Could not read the auditor accounts."),
      try: async () =>
        await db.user.findMany({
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

    listCases: (query: CaseListQuery) =>
      Effect.gen(function* listCasesEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* Effect.tryPromise({
          catch: () => databaseError("Could not read cases."),
          try: async () => {
            const rows = await db.verificationCase.findMany({
              include: caseInclude,
              orderBy: { createdAt: "desc" },
              take: 100,
              where: caseListWhereFor(query),
            });

            const names = await readAuditorNames(
              db,
              rows.map((row) => row.auditorId)
            );

            return rows.map((row) => toRow(row, now, names));
          },
        });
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
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.verificationCase.findUnique({
              include: caseInclude,
              where: { id: input.caseId },
            });

            if (!current) {
              failWith(notFoundError("Case not found."));
            }

            requireStatus(
              canAssignCase(current.status),
              "The case is not submitted."
            );

            if (current.auditorId === null || current.auditorId === "") {
              failWith(conflictError("The case holds no auditor. Assign one."));
            }

            if (current.auditorId === input.auditorId) {
              failWith(conflictError("The case already holds this auditor."));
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
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await tx.verificationCase.findUnique({
              include: caseInclude,
              where: { id: input.caseId },
            });

            if (!current) {
              failWith(notFoundError("Case not found."));
            }

            requireStatus(
              canReopenCase(current.status),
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
  }) satisfies VerificationRepositoryPort;
