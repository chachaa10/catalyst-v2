import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  conflictError,
  databaseError,
  notFoundError,
} from "../../../shared/errors";
import type {
  VerificationCaseDetail,
  VerificationCaseRow,
  VerificationRepositoryShape,
} from "../application/ports/verification-repository";
import type { VerificationStatus } from "../domain/case-policy";

const toRow = (row: {
  auditorId: string | null;
  company: { name: string };
  decidedAt: Date | null;
  id: string;
  program: { code: string };
  status: string;
  term: { code: string };
}): VerificationCaseRow => ({
  auditorId: row.auditorId,
  companyName: row.company.name,
  decisionDate: row.decidedAt?.toISOString() ?? null,
  id: row.id,
  programCode: row.program.code,
  status: row.status as VerificationStatus,
  termCode: row.term.code,
});

const toDetail = (row: {
  auditorId: string | null;
  company: { name: string };
  companyId: string;
  decidedAt: Date | null;
  decisionReason: string | null;
  id: string;
  program: { code: string };
  programId: string;
  reopenedAt: Date | null;
  reopenedById: string | null;
  status: string;
  term: { code: string };
  termId: string;
}): VerificationCaseDetail => ({
  ...toRow(row),
  companyId: row.companyId,
  decisionReason: row.decisionReason,
  programId: row.programId,
  reopenedAt: row.reopenedAt?.toISOString() ?? null,
  reopenedById: row.reopenedById,
  termId: row.termId,
});

export const createPrismaVerificationRepository = (
  db: Database
): VerificationRepositoryShape => ({
  getCase: (id: string) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the case."),
      try: () =>
        db.verificationCase.findUnique({
          include: {
            company: { select: { name: true } },
            program: { select: { code: true } },
            term: { select: { code: true } },
          },
          where: { id },
        }),
    }).pipe(Effect.map((row) => (row === null ? null : toDetail(row)))),

  listCases: (query: { search: string; status?: VerificationStatus }) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read cases."),
      try: () =>
        db.verificationCase.findMany({
          include: {
            company: { select: { name: true } },
            program: { select: { code: true } },
            term: { select: { code: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
          where: {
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
        }),
    }).pipe(Effect.map((rows) => rows.map(toRow))),

  reopenCase: (input: { actorId: string; caseId: string; reason: string }) =>
    Effect.tryPromise({
      catch: (cause) => {
        if (cause instanceof Error && cause.name === "AppError") {
          throw cause;
        }
        return databaseError("Could not reopen the case.");
      },
      try: () =>
        db.$transaction(async (tx) => {
          const current = await tx.verificationCase.findUnique({
            include: {
              company: { select: { name: true } },
              program: { select: { code: true } },
              term: { select: { code: true } },
            },
            where: { id: input.caseId },
          });
          if (!current) {
            throw notFoundError("Case not found.");
          }
          if (current.status !== "rejected") {
            throw conflictError("Only a rejected case can reopen.");
          }
          const updated = await tx.verificationCase.update({
            data: {
              decisionReason: input.reason,
              reopenedAt: new Date(),
              reopenedById: input.actorId,
              status: "submitted",
            },
            include: {
              company: { select: { name: true } },
              program: { select: { code: true } },
              term: { select: { code: true } },
            },
            where: { id: input.caseId },
          });
          await tx.auditEvent.create({
            data: {
              action: "verification_case.reopened",
              actorId: input.actorId,
              actorRole: "admin",
              outcome: "success",
              reason: input.reason,
              targetId: input.caseId,
              targetType: "verification_case",
            },
          });
          return toDetail(updated);
        }),
    }),
});
