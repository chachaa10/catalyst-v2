import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { shortKey } from "../../../shared/keys";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  RecruitmentClearance,
  RecruitmentReviewRepositoryShape,
  RecruitmentReviewRow,
  SubmitEvidenceResult,
} from "../application/ports/recruitment-review-repository";
import type {
  RecruitmentReviewKind,
  RecruitmentSubmissionStatus,
  ReviewRequestFacts,
} from "../domain/recruitment-review";
import {
  canAssignRequest,
  canClaimRequest,
  canDecideRequest,
  closesRequest,
  statusForDecision,
} from "../domain/recruitment-review";
import { auditorReviewReads } from "./prisma-auditor-review-reads";
import { attachAuditor, holdReview } from "./prisma-recruitment-review-guards";

const submissionSummary = {
  orderBy: { revision: "desc" },
  select: {
    companyName: true,
    decisionReason: true,
    registrationNumber: true,
    revision: true,
    status: true,
    submittedAt: true,
  },
  take: 1,
} as const;

const requestInclude = {
  company: { select: { name: true, status: true } },
  conflicts: { select: { auditorId: true } },
  submissions: submissionSummary,
} as const;

const requestSelect = {
  auditorId: true,
  closedAt: true,
  companyId: true,
  createdAt: true,
  id: true,
  kind: true,
  membershipId: true,
  ...requestInclude,
} as const;

interface RequestRecord {
  auditorId: string | null;
  closedAt: Date | null;
  company: { name: string; status: string };
  companyId: string;
  conflicts: { auditorId: string }[];
  createdAt: Date;
  id: string;
  kind: string;
  membershipId: string | null;
  submissions: {
    companyName: string | null;
    decisionReason: string | null;
    registrationNumber: string | null;
    revision: number;
    status: string;
    submittedAt: Date;
  }[];
}

const auditorNameFor = async (
  db: Pick<Database, "user">,
  auditorId: string | null
): Promise<string | null> => {
  if (!auditorId) {
    return null;
  }
  const row = await db.user.findUnique({
    select: { name: true },
    where: { id: auditorId },
  });
  return row?.name ?? null;
};

const toRow = (
  record: RequestRecord,
  auditorName: string | null,
  auditorId: string | null
): RecruitmentReviewRow => {
  const [latest] = record.submissions;
  return {
    auditorId: record.auditorId,
    auditorName,
    closedAt: record.closedAt?.toISOString() ?? null,
    companyId: record.companyId,
    companyName: record.company.name,
    conflicted: record.conflicts.some((row) => row.auditorId === auditorId),
    createdAt: record.createdAt.toISOString(),
    decisionReason: latest?.decisionReason ?? null,
    id: record.id,
    kind: record.kind as RecruitmentReviewKind,
    latestRevision: latest?.revision ?? null,
    latestStatus: (latest?.status as RecruitmentSubmissionStatus) ?? null,
    membershipId: record.membershipId,
    registrationNumber: latest?.registrationNumber ?? null,
    submittedAt: latest?.submittedAt.toISOString() ?? null,
  };
};

const factsFor = (
  record: RequestRecord,
  auditorId: string
): ReviewRequestFacts => ({
  auditorId: record.auditorId,
  conflicted: record.conflicts.some((row) => row.auditorId === auditorId),
  closedAt: record.closedAt,
  latestStatus:
    (record.submissions[0]?.status as RecruitmentSubmissionStatus) ?? null,
  requestId: record.id,
});

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const readRequest = async (
  client: TransactionClient,
  requestId: string
): Promise<RequestRecord> => {
  const record = await client.recruitmentReviewRequest.findUnique({
    select: requestSelect,
    where: { id: requestId },
  });
  if (!record) {
    throw notFoundError("Review request not found.");
  }
  return record;
};

export const createPrismaRecruitmentReviewRepository = (
  db: Database
): RecruitmentReviewRepositoryShape => ({
  ...auditorReviewReads(db),
  assignRequest: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not assign the request."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readRequest(tx, input.requestId);
          const facts = factsFor(current, input.auditorId);
          if (!canAssignRequest(facts)) {
            throw conflictError("The request already holds an auditor.");
          }
          const auditor = await tx.userRoleAssignment.findFirst({
            select: { userId: true },
            where: {
              revokedAt: null,
              role: "AUDITOR",
              userId: input.auditorId,
            },
          });
          if (!auditor) {
            throw validationError("Choose an auditor.");
          }
          await attachAuditor(tx, input);
          const updated = await readRequest(tx, input.requestId);
          await appendAuditRow(tx, {
            action: "recruitment.assign",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: { auditorId: input.auditorId, kind: current.kind },
            outcome: "done",
            targetId: current.id,
            targetType: "recruitment_review",
          });
          // The transaction holds the connection, so the name read joins it.
          return toRow(
            updated,
            await auditorNameFor(tx, input.auditorId),
            input.auditorId
          );
        }),
    }),

  claimRequest: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not claim the request."),
      try: () =>
        db.$transaction(async (tx) => {
          const current = await readRequest(tx, input.requestId);
          const facts = factsFor(current, input.auditorId);
          if (facts.conflicted) {
            throw conflictError(
              "You declared a conflict on this company. The admin assigns another auditor."
            );
          }
          if (!canClaimRequest(facts, input.auditorId)) {
            throw conflictError("The request already holds an auditor.");
          }
          await attachAuditor(tx, input);
          const updated = await readRequest(tx, input.requestId);
          await appendAuditRow(tx, {
            action: "recruitment.claim",
            actorId: input.auditorId,
            actorRole: "auditor",
            metadata: { kind: current.kind },
            outcome: "done",
            targetId: current.id,
            targetType: "recruitment_review",
          });
          return toRow(
            updated,
            await auditorNameFor(tx, input.auditorId),
            input.auditorId
          );
        }),
    }),

  decideRequest: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not decide the request."),
      try: () =>
        db.$transaction(async (tx) => {
          await holdReview(tx, {
            auditorId: input.auditorId,
            // A decided request, or a request that another auditor holds,
            // takes no second decision.
            message:
              "This request holds a decision or another owner. Reload the request to read the check.",
            requestId: input.requestId,
            unclaimed: false,
          });
          const current = await readRequest(tx, input.requestId);
          const facts = factsFor(current, input.auditorId);
          if (!canDecideRequest(facts, input.auditorId)) {
            throw conflictError(
              "Only the assigned auditor decides this request."
            );
          }
          const submission = await tx.recruitmentSubmission.findFirst({
            orderBy: { revision: "desc" },
            select: { id: true, revision: true, status: true },
            where: { requestId: input.requestId },
          });
          if (!submission) {
            throw conflictError("The request holds no evidence to decide.");
          }
          // The repeat guard runs first: a request holds one decision.
          if (submission.status !== "in_review") {
            throw conflictError(
              "This request holds a decision. Reload the request to read the check."
            );
          }
          // A decision names the copy that the auditor read.
          if (submission.revision !== input.expectedRevision) {
            throw conflictError(
              "The request holds another copy. Reload the request before you decide."
            );
          }
          const status = statusForDecision(input.decision);
          await tx.recruitmentSubmission.update({
            data: {
              decidedAt: new Date(),
              decidedById: input.auditorId,
              decisionItem: input.decisionItem,
              decisionReason: input.reason,
              status,
            },
            where: { id: submission.id },
          });
          const closed = closesRequest(input.decision);
          const updated = await tx.recruitmentReviewRequest.update({
            data: closed ? { closedAt: new Date() } : {},
            select: requestSelect,
            where: { id: input.requestId },
          });
          await appendAuditRow(tx, {
            action: "recruitment.decide",
            actorId: input.auditorId,
            actorRole: input.actorRole,
            metadata: {
              decision: input.decision,
              kind: current.kind,
              revision: submission.revision,
              status,
            },
            outcome: "done",
            reason: input.reason,
            targetId: current.id,
            targetType: "recruitment_review",
          });
          // The transaction holds the connection, so the name read joins it.
          return toRow(
            updated,
            await auditorNameFor(tx, input.auditorId),
            input.auditorId
          );
        }),
    }),

  declareConflict: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not declare the conflict."),
      try: () =>
        db.$transaction(async (tx) => {
          await holdReview(tx, {
            auditorId: input.auditorId,
            message: "The request is not open for this auditor.",
            requestId: input.requestId,
            unclaimed: true,
          });
          const current = await readRequest(tx, input.requestId);
          await tx.recruitmentReviewConflict.upsert({
            create: { auditorId: input.auditorId, requestId: input.requestId },
            update: {},
            where: {
              requestId_auditorId: {
                auditorId: input.auditorId,
                requestId: input.requestId,
              },
            },
          });
          const dropSelf = current.auditorId === input.auditorId;
          const updated = await tx.recruitmentReviewRequest.update({
            data: dropSelf ? { assignedAt: null, auditorId: null } : {},
            select: requestSelect,
            where: { id: input.requestId },
          });
          await appendAuditRow(tx, {
            action: "recruitment.conflict",
            actorId: input.auditorId,
            actorRole: "auditor",
            metadata: { kind: current.kind, released: dropSelf },
            outcome: "done",
            targetId: current.id,
            targetType: "recruitment_review",
          });
          return toRow(
            updated,
            await auditorNameFor(tx, updated.auditorId),
            input.auditorId
          );
        }),
    }),

  getRequest: (id) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the request."),
      try: async () => {
        const record = await db.recruitmentReviewRequest.findUnique({
          select: requestSelect,
          where: { id },
        });
        if (!record) {
          return null;
        }
        return toRow(record, await auditorNameFor(db, record.auditorId), null);
      },
    }),

  listRequests: (query) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the requests."),
      try: async () => {
        const records = await db.recruitmentReviewRequest.findMany({
          orderBy: { createdAt: "asc" },
          select: requestSelect,
          where: {
            ...(query.companyId ? { companyId: query.companyId } : {}),
            ...(query.openOnly ? { closedAt: null } : {}),
            ...(query.actorRole === "auditor" && query.auditorId
              ? {
                  conflicts: { none: { auditorId: query.auditorId } },
                  OR: [{ auditorId: null }, { auditorId: query.auditorId }],
                }
              : {}),
          },
        });
        const auditorIds = [
          ...new Set(
            records
              .map((record) => record.auditorId)
              .filter((id): id is string => id !== null)
          ),
        ];
        const accounts =
          auditorIds.length === 0
            ? []
            : await db.user.findMany({
                select: { id: true, name: true },
                where: { id: { in: auditorIds } },
              });
        const names = new Map(accounts.map((row) => [row.id, row.name]));
        return records.map((record) =>
          toRow(
            record,
            record.auditorId ? (names.get(record.auditorId) ?? null) : null,
            query.auditorId ?? null
          )
        );
      },
    }),

  readClearance: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the clearance."),
      try: async (): Promise<RecruitmentClearance> => {
        const company = await db.company.findUnique({
          select: { status: true },
          where: { id: input.companyId },
        });
        if (!company) {
          throw notFoundError("Company not found.");
        }
        const membership = input.userId
          ? await db.companyMembership.findFirst({
              select: { id: true, status: true },
              where: { companyId: input.companyId, userId: input.userId },
            })
          : null;
        const latestStatus = async (where: {
          kind: RecruitmentReviewKind;
          membershipId?: string;
        }): Promise<RecruitmentSubmissionStatus | null> => {
          const record = await db.recruitmentReviewRequest.findFirst({
            orderBy: { createdAt: "desc" },
            select: { submissions: submissionSummary },
            where: { ...where, companyId: input.companyId },
          });
          return (
            (record?.submissions[0]?.status as RecruitmentSubmissionStatus) ??
            null
          );
        };
        return {
          companyReview: await latestStatus({ kind: "company_registration" }),
          companySuspended: company.status === "suspended",
          membershipActive: membership?.status === "active",
          representativeReview:
            membership?.status === "active"
              ? await latestStatus({
                  kind: "representative_authority",
                  membershipId: membership.id,
                })
              : null,
        };
      },
    }),

  submitEvidence: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not submit the evidence."),
      try: () =>
        db.$transaction(
          async (tx): Promise<SubmitEvidenceResult> => {
            const membership = await tx.companyMembership.findFirst({
              select: { id: true, status: true },
              where: { companyId: input.companyId, userId: input.actorId },
            });
            if (!membership || membership.status !== "active") {
              throw conflictError(
                "An active company membership is needed to act for the company."
              );
            }
            if (
              input.kind === "representative_authority" &&
              input.membershipId !== null &&
              input.membershipId !== membership.id
            ) {
              throw conflictError("The request covers another representative.");
            }
            const documents = await tx.document.findMany({
              select: {
                id: true,
                ownerId: true,
                ownerType: true,
                type: true,
                uploadedById: true,
              },
              where: {
                archivedAt: null,
                id: { in: [...input.documentIds] },
                scanStatus: "ready",
              },
            });
            if (documents.length !== input.documentIds.length) {
              throw validationError("Choose the evidence files again.");
            }
            for (const document of documents) {
              if (
                document.ownerType !== "company" ||
                document.ownerId !== input.companyId
              ) {
                throw validationError(
                  "Each evidence file must belong to the company."
                );
              }
              const allowed =
                input.kind === "representative_authority"
                  ? document.type === "representative_authority" &&
                    document.uploadedById === input.actorId
                  : document.type === "registration" ||
                    document.type === "business_license";
              if (!allowed) {
                throw validationError(
                  "Each evidence file must hold the expected document type."
                );
              }
            }

            const membershipId =
              input.kind === "representative_authority" ? membership.id : null;
            const open = await tx.recruitmentReviewRequest.findFirst({
              orderBy: { createdAt: "desc" },
              select: { id: true },
              where: {
                closedAt: null,
                companyId: input.companyId,
                kind: input.kind,
                membershipId,
              },
            });
            const request =
              open ??
              (await tx.recruitmentReviewRequest.create({
                data: {
                  code: shortKey("rr"),
                  companyId: input.companyId,
                  kind: input.kind,
                  membershipId,
                },
                select: { id: true },
              }));
            const last = await tx.recruitmentSubmission.findFirst({
              orderBy: { revision: "desc" },
              select: { revision: true },
              where: { requestId: request.id },
            });
            const revision = (last?.revision ?? 0) + 1;
            const submission = await tx.recruitmentSubmission.create({
              data: {
                companyName: input.companyName,
                registrationNumber: input.registrationNumber,
                requestId: request.id,
                revision,
                status: "in_review",
                submittedById: input.actorId,
                ...(input.documentIds.length > 0
                  ? {
                      evidence: {
                        create: input.documentIds.map((documentId) => ({
                          documentId,
                        })),
                      },
                    }
                  : {}),
              },
              select: { id: true },
            });
            await appendAuditRow(tx, {
              action: open ? "recruitment.resubmit" : "recruitment.submit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                documentCount: input.documentIds.length,
                kind: input.kind,
                revision,
              },
              outcome: "done",
              targetId: request.id,
              targetType: "recruitment_review",
            });
            return {
              requestId: request.id,
              revision,
              status: "in_review",
              submissionId: submission.id,
            };
          },
          { timeout: 20_000 }
        ),
    }),
});
