import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  DecideRequestInput,
  RecruitmentClearance,
  RecruitmentReviewRepository as RecruitmentReviewRepositoryKey,
  RecruitmentReviewRow,
  SubmitEvidenceInput,
  SubmitEvidenceResult,
} from "@core/modules/verification/application/ports/recruitment-review-repository";
import type {
  RecruitmentReviewKind,
  RecruitmentSubmissionStatus,
  ReviewRequestFacts,
} from "@core/modules/verification/domain/recruitment-review";
import {
  canAssignRequest,
  canClaimRequest,
  canDecideRequest,
  closesRequest,
  statusForDecision,
} from "@core/modules/verification/domain/recruitment-review";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { shortKey } from "@core/shared/keys";
import type { Context } from "effect";
import { Effect } from "effect";

import { auditorReviewReads } from "./prisma-auditor-review-reads";
import { attachAuditor, holdReview } from "./prisma-recruitment-review-guards";

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey extends Context.Key<
    infer _Identifier,
    infer Service
  >
    ? Service
    : never;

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
  kind: RecruitmentReviewKind;
  membershipId: string | null;
  submissions: {
    companyName: string | null;
    decisionReason: string | null;
    registrationNumber: string | null;
    revision: number;
    status: RecruitmentSubmissionStatus;
    submittedAt: Date;
  }[];
}

const auditorNameFor = async (
  db: Pick<Database, "user">,
  auditorId: string | null
) => {
  if (auditorId === null || auditorId === "") {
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
) => {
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
    kind: record.kind,
    latestRevision: latest?.revision ?? null,
    latestStatus: latest?.status ?? null,
    membershipId: record.membershipId,
    registrationNumber: latest?.registrationNumber ?? null,
    submittedAt: latest?.submittedAt.toISOString() ?? null,
  } satisfies RecruitmentReviewRow;
};

const factsFor = (record: RequestRecord, auditorId: string) =>
  ({
    auditorId: record.auditorId,
    conflicted: record.conflicts.some((row) => row.auditorId === auditorId),
    closedAt: record.closedAt,
    latestStatus: record.submissions[0]?.status ?? null,
    requestId: record.id,
  }) satisfies ReviewRequestFacts;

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

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

interface ReviewListQuery {
  actorRole: string;
  auditorId?: string | null;
  companyId?: string | null;
  openOnly: boolean;
}

interface ReviewListWhere {
  closedAt?: null;
  companyId?: string;
  conflicts?: { none: { auditorId: string } };
  OR?: { auditorId: string | null }[];
}

const listWhereFor = (query: ReviewListQuery) => {
  const where: ReviewListWhere = {};

  if (
    query.companyId !== null &&
    query.companyId !== undefined &&
    query.companyId !== ""
  ) {
    where.companyId = query.companyId;
  }

  if (query.openOnly) {
    where.closedAt = null;
  }

  if (
    query.actorRole === "auditor" &&
    query.auditorId !== null &&
    query.auditorId !== undefined &&
    query.auditorId !== ""
  ) {
    where.conflicts = { none: { auditorId: query.auditorId } };
    where.OR = [{ auditorId: null }, { auditorId: query.auditorId }];
  }

  return where;
};

const auditorNameFrom = (
  auditorId: string | null,
  names: ReadonlyMap<string, string>
) =>
  auditorId !== null && auditorId !== ""
    ? (names.get(auditorId) ?? null)
    : null;

const activeMembershipFor = async (
  tx: TransactionClient,
  input: SubmitEvidenceInput
) => {
  const membership = await tx.companyMembership.findFirst({
    select: { id: true, status: true },
    where: { companyId: input.companyId, userId: input.actorId },
  });

  if (!membership || membership.status !== "active") {
    failWith(
      conflictError(
        "An active company membership is needed to act for the company."
      )
    );
  }

  if (
    input.kind === "representative_authority" &&
    input.membershipId !== null &&
    input.membershipId !== membership.id
  ) {
    failWith(conflictError("The request covers another representative."));
  }

  return membership;
};

const documentsForEvidence = async (
  tx: TransactionClient,
  input: SubmitEvidenceInput
) => {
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
    failWith(validationError("Choose the evidence files again."));
  }

  for (const document of documents) {
    if (
      document.ownerType !== "company" ||
      document.ownerId !== input.companyId
    ) {
      failWith(
        validationError("Each evidence file must belong to the company.")
      );
    }

    const allowed =
      input.kind === "representative_authority"
        ? document.type === "representative_authority" &&
          document.uploadedById === input.actorId
        : document.type === "registration" ||
          document.type === "business_license";

    if (!allowed) {
      failWith(
        validationError(
          "Each evidence file must hold the expected document type."
        )
      );
    }
  }

  return documents;
};

const submissionDataFor = (
  input: SubmitEvidenceInput,
  requestId: string,
  revision: number
) => {
  const data = {
    companyName: input.companyName,
    registrationNumber: input.registrationNumber,
    requestId,
    revision,
    status: "in_review",
    submittedById: input.actorId,
  } satisfies {
    companyName: string | null;
    registrationNumber: string | null;
    requestId: string;
    revision: number;
    status: "in_review";
    submittedById: string;
  };

  if (input.documentIds.length > 0) {
    return {
      ...data,
      evidence: {
        create: input.documentIds.map((documentId) => ({ documentId })),
      },
    };
  }

  return data;
};

const submissionForDecision = async (
  tx: TransactionClient,
  input: DecideRequestInput,
  facts: ReviewRequestFacts
) => {
  if (!canDecideRequest(facts, input.auditorId)) {
    failWith(conflictError("Only the assigned auditor decides this request."));
  }

  const submission = await tx.recruitmentSubmission.findFirst({
    orderBy: { revision: "desc" },
    select: { id: true, revision: true, status: true },
    where: { requestId: input.requestId },
  });

  if (!submission) {
    failWith(conflictError("The request holds no evidence to decide."));
  }

  if (submission.status !== "in_review") {
    failWith(
      conflictError(
        "This request holds a decision. Reload the request to read the check."
      )
    );
  }

  if (submission.revision !== input.expectedRevision) {
    failWith(
      conflictError(
        "The request holds another copy. Reload the request before you decide."
      )
    );
  }

  return submission;
};

const reviewRequestFor = async (
  tx: TransactionClient,
  input: SubmitEvidenceInput,
  membershipId: string | null
) => {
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

  if (open) {
    return { id: open.id, reopened: true };
  }

  const created = await tx.recruitmentReviewRequest.create({
    data: {
      code: shortKey("rr"),
      companyId: input.companyId,
      kind: input.kind,
      membershipId,
    },
    select: { id: true },
  });

  return { id: created.id, reopened: false };
};

const auditActionFor = (reopened: boolean) =>
  reopened ? "recruitment.resubmit" : "recruitment.submit";

const readRequest = async (client: TransactionClient, requestId: string) => {
  const record = await client.recruitmentReviewRequest.findUnique({
    select: requestSelect,
    where: { id: requestId },
  });

  if (!record) {
    failWith(notFoundError("Review request not found."));
  }

  return record;
};

export const createPrismaRecruitmentReviewRepository = (db: Database) =>
  ({
    ...auditorReviewReads(db),
    assignRequest: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not assign the request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readRequest(tx, input.requestId);
            const facts = factsFor(current, input.auditorId);

            if (!canAssignRequest(facts)) {
              failWith(conflictError("The request already holds an auditor."));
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
              failWith(validationError("Choose an auditor."));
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
        try: async () =>
          await db.$transaction(async (tx) => {
            const current = await readRequest(tx, input.requestId);
            const facts = factsFor(current, input.auditorId);

            if (facts.conflicted) {
              failWith(
                conflictError(
                  "You declared a conflict on this company. The admin assigns another auditor."
                )
              );
            }

            if (!canClaimRequest(facts, input.auditorId)) {
              failWith(conflictError("The request already holds an auditor."));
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
        try: async () =>
          await db.$transaction(async (tx) => {
            await holdReview(tx, {
              auditorId: input.auditorId,

              message:
                "This request holds a decision or another owner. Reload the request to read the check.",
              requestId: input.requestId,
              unclaimed: false,
            });
            const current = await readRequest(tx, input.requestId);
            const facts = factsFor(current, input.auditorId);
            const submission = await submissionForDecision(tx, input, facts);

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
        try: async () =>
          await db.$transaction(async (tx) => {
            await holdReview(tx, {
              auditorId: input.auditorId,
              message: "The request is not open for this auditor.",
              requestId: input.requestId,
              unclaimed: true,
            });
            const current = await readRequest(tx, input.requestId);
            await tx.recruitmentReviewConflict.upsert({
              create: {
                auditorId: input.auditorId,
                requestId: input.requestId,
              },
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

          return toRow(
            record,
            await auditorNameFor(db, record.auditorId),
            null
          );
        },
      }),

    listRequests: (query) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the requests."),
        try: async () => {
          const records = await db.recruitmentReviewRequest.findMany({
            orderBy: { createdAt: "asc" },
            select: requestSelect,
            where: listWhereFor(query),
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
              auditorNameFrom(record.auditorId, names),
              query.auditorId ?? null
            )
          );
        },
      }),

    readClearance: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the clearance."),
        try: async () => {
          const company = await db.company.findUnique({
            select: { status: true },
            where: { id: input.companyId },
          });

          if (!company) {
            failWith(notFoundError("Company not found."));
          }

          const membership =
            input.userId !== null && input.userId !== ""
              ? await db.companyMembership.findFirst({
                  select: { id: true, status: true },
                  where: { companyId: input.companyId, userId: input.userId },
                })
              : null;

          const latestStatus = async (where: {
            kind: RecruitmentReviewKind;
            membershipId?: string;
          }) => {
            const record = await db.recruitmentReviewRequest.findFirst({
              orderBy: { createdAt: "desc" },
              select: { submissions: submissionSummary },
              where: { ...where, companyId: input.companyId },
            });

            return record?.submissions[0]?.status ?? null;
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
          } satisfies RecruitmentClearance;
        },
      }),

    submitEvidence: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the evidence."),
        try: async () =>
          await db.$transaction(
            async (tx) => {
              const membership = await activeMembershipFor(tx, input);

              await documentsForEvidence(tx, input);

              const membershipId =
                input.kind === "representative_authority"
                  ? membership.id
                  : null;

              const request = await reviewRequestFor(tx, input, membershipId);

              const last = await tx.recruitmentSubmission.findFirst({
                orderBy: { revision: "desc" },
                select: { revision: true },
                where: { requestId: request.id },
              });

              const revision = (last?.revision ?? 0) + 1;

              const submission = await tx.recruitmentSubmission.create({
                data: submissionDataFor(input, request.id, revision),
                select: { id: true },
              });

              await appendAuditRow(tx, {
                action: auditActionFor(request.reopened),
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
              } satisfies SubmitEvidenceResult;
            },
            { timeout: 20_000 }
          ),
      }),
  }) satisfies RecruitmentReviewRepositoryPort;
