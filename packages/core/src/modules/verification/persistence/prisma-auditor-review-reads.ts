import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  AuditorReviewDetail,
  RecruitmentReviewRepository as RecruitmentReviewRepositoryKey,
} from "@core/modules/verification/application/ports/recruitment-review-repository";
import { databaseError } from "@core/shared/errors";
import type { Context } from "effect";
import { Effect } from "effect";

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey extends Context.Key<
    infer _Identifier,
    infer Service
  >
    ? Service
    : never;

const visibleToAuditor = (auditorId: string, id: string) => ({
  conflicts: { none: { auditorId } },
  id,
  OR: [{ auditorId }, { auditorId: null, closedAt: null }],
});

const readyDocument = { archivedAt: null, scanStatus: "ready" } as const;

const findRequest = async (
  db: Database,
  auditorId: string,
  requestId: string
) =>
  await db.recruitmentReviewRequest.findFirst({
    select: {
      auditorId: true,
      closedAt: true,
      company: { select: { name: true } },
      companyId: true,
      createdAt: true,
      id: true,
      kind: true,
      membership: { select: { userId: true } },
      membershipId: true,
      submissions: {
        orderBy: { revision: "asc" },
        select: {
          companyName: true,
          decidedAt: true,
          decidedById: true,
          decisionReason: true,
          evidence: {
            select: {
              document: {
                select: { fileName: true, id: true, sizeBytes: true },
              },
            },
            where: { document: readyDocument },
          },
          id: true,
          registrationNumber: true,
          revision: true,
          status: true,
          submittedAt: true,
          submittedById: true,
        },
      },
    },
    where: visibleToAuditor(auditorId, requestId),
  });

type AuditorRequest = NonNullable<Awaited<ReturnType<typeof findRequest>>>;

const reviewerAccounts = async (db: Database, request: AuditorRequest) => {
  const latest = request.submissions.at(-1);
  const representativeId = request.membership?.userId ?? latest?.submittedById;
  const accountIds = new Set<string>();

  if (
    representativeId !== null &&
    representativeId !== undefined &&
    representativeId !== ""
  ) {
    accountIds.add(representativeId);
  }

  if (request.auditorId !== null && request.auditorId !== "") {
    accountIds.add(request.auditorId);
  }

  for (const submission of request.submissions) {
    accountIds.add(submission.submittedById);

    if (submission.decidedById !== null && submission.decidedById !== "") {
      accountIds.add(submission.decidedById);
    }
  }

  const accounts = await db.user.findMany({
    select: { email: true, id: true, name: true },
    where: { id: { in: [...accountIds] } },
  });

  return { accounts, representativeId };
};

const reviewHistory = (
  request: AuditorRequest,
  names: ReadonlyMap<string, string>
) => {
  const history: AuditorReviewDetail["history"] = [];

  for (const submission of request.submissions) {
    history.push({
      action: "submitted",
      actorName: names.get(submission.submittedById) ?? null,
      at: submission.submittedAt.toISOString(),
      id: `${submission.id}:submitted`,
      reason: null,
    });

    if (
      submission.decidedAt !== null &&
      submission.decidedById !== null &&
      submission.decidedById !== "" &&
      submission.status !== "in_review"
    ) {
      history.push({
        action: submission.status,
        actorName: names.get(submission.decidedById) ?? null,
        at: submission.decidedAt.toISOString(),
        id: `${submission.id}:decided`,
        reason: submission.decisionReason,
      });
    }
  }

  return history;
};

const reviewRow = (
  request: AuditorRequest,
  names: ReadonlyMap<string, string>
) => {
  const latest = request.submissions.at(-1);

  return {
    auditorId: request.auditorId,
    auditorName:
      request.auditorId !== null && request.auditorId !== ""
        ? (names.get(request.auditorId) ?? null)
        : null,
    closedAt: request.closedAt?.toISOString() ?? null,
    companyId: request.companyId,
    companyName: request.company.name,
    conflicted: false,
    createdAt: request.createdAt.toISOString(),
    decisionReason: latest?.decisionReason ?? null,
    id: request.id,
    kind: request.kind,
    latestRevision: latest?.revision ?? null,
    latestStatus: latest?.status ?? null,
    membershipId: request.membershipId,
    registrationNumber: latest?.registrationNumber ?? null,
    submittedAt: latest?.submittedAt.toISOString() ?? null,
  } satisfies AuditorReviewDetail["row"];
};

const requestDetail = async (
  db: Database,
  auditorId: string,
  requestId: string
) => {
  const request = await findRequest(db, auditorId, requestId);

  if (!request) {
    return null;
  }

  const { accounts, representativeId } = await reviewerAccounts(db, request);
  const names = new Map(accounts.map((account) => [account.id, account.name]));
  const representative = accounts.find(({ id }) => id === representativeId);
  const latest = request.submissions.at(-1);

  return {
    evidence: request.submissions.flatMap((submission) =>
      submission.evidence.map(({ document }) => ({
        ...document,
        revision: submission.revision,
        status: submission.status,
      }))
    ),
    history: reviewHistory(request, names),
    legalName: latest?.companyName ?? request.company.name,
    representativeEmail: representative?.email ?? null,
    representativeName: representative?.name ?? null,
    row: reviewRow(request, names),
  };
};

export const auditorReviewReads = (db: Database) =>
  ({
    readAuditorDetail: ({ auditorId, requestId }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the review request."),
        try: async () => await requestDetail(db, auditorId, requestId),
      }),
    readAuditorEvidence: ({ auditorId, documentId, requestId }) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the evidence file."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const document = await tx.document.findFirst({
              select: { detectedType: true, fileName: true, storageKey: true },
              where: {
                ...readyDocument,
                id: documentId,
                recruitmentEvidence: {
                  some: {
                    submission: {
                      request: visibleToAuditor(auditorId, requestId),
                    },
                  },
                },
              },
            });

            if (document === null) {
              return null;
            }

            const { detectedType } = document;

            if (detectedType === null || detectedType === "") {
              return null;
            }

            await appendAuditRow(tx, {
              action: "company_document.read",
              actorId: auditorId,
              actorRole: "auditor",
              metadata: { reviewRequestId: requestId },
              outcome: "done",
              targetId: documentId,
              targetType: "document",
            });

            return {
              contentType: detectedType,
              fileName: document.fileName,
              storageKey: document.storageKey,
            };
          }),
      }),
  }) satisfies Pick<
    RecruitmentReviewRepositoryPort,
    "readAuditorDetail" | "readAuditorEvidence"
  >;
