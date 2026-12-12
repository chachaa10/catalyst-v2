import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  DecideRequestInput,
  RecruitmentClearance,
  RecruitmentReviewRepository as RecruitmentReviewRepositoryKey,
  RecruitmentReviewRow,
  SubmitEvidenceInput,
  SubmitEvidenceResult,
} from "@core/modules/verification/application/ports/recruitment-review-repository";
import type { RecruitmentSubmissionStatus } from "@core/modules/verification/domain/recruitment-review";
import { statusForDecision } from "@core/modules/verification/domain/recruitment-review";
import {
  AppError,
  conflictError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
import { Effect } from "effect";

import { company_managerReviewReads } from "./prisma-auditor-review-reads.js";
import {
  companyClosed,
  companyFactsSelect,
  companySubmissionStatus,
  findCompanyBySlug,
  latestCompanyDocument,
  latestProofStatus,
  latestReviewerId,
  membershipFor,
  representativeSubmissionStatus,
  resolveRecruitmentSubject,
} from "./prisma-recruitment-review-guards.js";
import type {
  CompanyFacts,
  RecruitmentSubject,
  RepresentativeFacts,
} from "./prisma-recruitment-review-guards.js";

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey.Service;

type TxClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

const asAppError = (cause: unknown, fallback: string) =>
  cause instanceof AppError ? cause : databaseError(fallback);

const reviewerName = async (
  client: TxClient | Database,
  reviewerId: bigint | null
) => {
  if (reviewerId === null) {
    return null;
  }

  const reviewer = await client.user.findUnique({
    select: { name: true },
    where: { id: reviewerId },
  });

  return reviewer?.name ?? null;
};

const companyRow = async (
  client: TxClient | Database,
  company: CompanyFacts
): Promise<RecruitmentReviewRow> => {
  const latestDoc = await client.companyDocument.findFirst({
    orderBy: { versionNo: "desc" },
    select: { createdAt: true, versionNo: true },
    where: { companyId: company.id, documentType: "registration" },
  });

  const reviewerId = await latestReviewerId(client, company.id);

  return {
    company_managerId: reviewerId === null ? null : String(reviewerId),
    company_managerName: await reviewerName(client, reviewerId),
    closedAt: companyClosed(company) ? company.updatedAt.toISOString() : null,
    companyId: company.slug,
    companyName: company.registeredName,
    conflicted: false,
    createdAt: company.createdAt.toISOString(),
    decisionReason: company.statusReason,
    id: company.slug,
    kind: "company_registration",
    latestRevision: latestDoc?.versionNo ?? null,
    latestStatus: companySubmissionStatus(company),
    membershipId: null,
    registrationNumber: company.registrationNumber,
    submittedAt: latestDoc?.createdAt.toISOString() ?? null,
  };
};

const representativeRow = async (
  client: TxClient | Database,
  representative: RepresentativeFacts,
  company: CompanyFacts
): Promise<RecruitmentReviewRow> => {
  const proof = await latestCompanyDocument(
    client,
    company.id,
    "proof_of_authority"
  );

  const status = representativeSubmissionStatus(
    representative,
    proof?.status ?? null
  );

  const closed = status === "approved" || status === "rejected";

  return {
    company_managerId: null,
    company_managerName: null,
    closedAt: closed ? representative.updatedAt.toISOString() : null,
    companyId: company.slug,
    companyName: company.registeredName,
    conflicted: false,
    createdAt: representative.createdAt.toISOString(),
    decisionReason: proof?.reviewFeedback ?? null,
    id: representative.slug,
    kind: "representative_authority",
    latestRevision: proof?.versionNo ?? null,
    latestStatus: status,
    membershipId: representative.slug,
    registrationNumber: company.registrationNumber,
    submittedAt: proof === null ? null : proof.updatedAt.toISOString(),
  };
};

const rowForSubject = async (
  client: TxClient | Database,
  subject: RecruitmentSubject,
  managerOverride: string | null = null
): Promise<RecruitmentReviewRow> => {
  const row =
    subject.kind === "representative_authority"
      ? await representativeRow(client, subject.representative, subject.company)
      : await companyRow(client, subject.company);

  if (managerOverride === null) {
    return row;
  }

  return {
    ...row,
    company_managerId: managerOverride,
    company_managerName: await reviewerName(
      client,
      toBigIntId(managerOverride)
    ),
  };
};

const requireSubject = async (client: TxClient, requestId: string) => {
  const subject = await resolveRecruitmentSubject(client, requestId);

  if (subject === null) {
    throw notFoundError("Review request not found.");
  }

  return subject;
};

const requireCompany = async (client: TxClient | Database, slug: string) => {
  const company = await findCompanyBySlug(client, slug);

  if (company === null) {
    throw notFoundError("Company not found.");
  }

  return company;
};

const requireManager = async (client: TxClient, managerId: string) => {
  const managerIdBigInt = toBigIntId(managerId);

  const manager =
    managerIdBigInt === null
      ? null
      : await client.user.findFirst({
          select: { id: true },
          where: {
            archivedAt: null,
            id: managerIdBigInt,
            role: "company_manager",
            status: "active",
          },
        });

  if (manager === null) {
    throw validationError("Choose an company_manager.");
  }

  return manager;
};

const isOpenStatus = (status: RecruitmentSubmissionStatus | null) =>
  status === "in_review" || status === "returned";

const resolveFiles = async (client: TxClient, input: SubmitEvidenceInput) => {
  const files = await client.file.findMany({
    select: { id: true, scanStatus: true, slug: true, uploadedById: true },
    where: { slug: { in: [...input.documentIds] } },
  });

  if (files.length !== new Set(input.documentIds).size) {
    throw validationError("Choose the evidence files again.");
  }

  for (const file of files) {
    if (file.scanStatus !== "clean") {
      throw validationError("Choose the evidence files again.");
    }

    if (file.uploadedById !== toBigIntId(input.actorId)) {
      throw validationError("Attach only your own evidence files.");
    }
  }

  return files;
};

const ensureRepresentative = async (
  client: TxClient,
  company: CompanyFacts,
  input: SubmitEvidenceInput,
  membership: Awaited<ReturnType<typeof membershipFor>>
) => {
  if (membership.representative !== null) {
    return membership.representative;
  }

  const actorId = toBigIntId(input.actorId);

  const actor =
    actorId === null
      ? null
      : await client.user.findUnique({
          select: { email: true, name: true },
          where: { id: actorId },
        });

  if (actor === null || actorId === null) {
    throw validationError("The submitting account is invalid.");
  }

  return await client.companyRepresentative.create({
    data: {
      companyId: company.id,
      email: actor.email,
      fullName: actor.name,
      slug: randomUUID(),
      userId: actorId,
    },
    select: {
      companyId: true,
      createdAt: true,
      email: true,
      fullName: true,
      id: true,
      isAuthorizedRepresentative: true,
      slug: true,
      status: true,
      updatedAt: true,
      userId: true,
    },
  });
};

const linkEvidence = async (
  client: TxClient,
  company: CompanyFacts,
  documentType: "proof_of_authority" | "registration",
  files: readonly { id: bigint }[]
) => {
  const latest = await latestCompanyDocument(client, company.id, documentType);
  let versionNo = (latest?.versionNo ?? 0) + 1;
  let lastSlug = "";

  for (const file of files) {
    const created = await client.companyDocument.create({
      data: {
        companyId: company.id,
        documentType,
        fileId: file.id,
        slug: randomUUID(),
        status: "submitted",
        versionNo,
      },
      select: { slug: true },
    });

    lastSlug = created.slug;
    versionNo += 1;
  }

  return { lastSlug, revision: versionNo - 1 };
};

const revisionFor = async (client: TxClient, subject: RecruitmentSubject) => {
  const documentType =
    subject.kind === "representative_authority"
      ? "proof_of_authority"
      : "registration";

  const latest = await latestCompanyDocument(
    client,
    subject.company.id,
    documentType
  );

  return latest?.versionNo ?? 1;
};

const openSubject = async (client: TxClient, subject: RecruitmentSubject) => {
  const row = await rowForSubject(client, subject);

  if (!isOpenStatus(row.latestStatus)) {
    throw conflictError(
      "This request holds a decision. Reload the request to read the check."
    );
  }

  return row;
};

const companyDbStatusFor = (decision: DecideRequestInput["decision"]) => {
  if (decision === "approve") {
    return "verified";
  }

  if (decision === "reject") {
    return "rejected";
  }

  return "needs_revision";
};

const companyDecisionFor = (decision: DecideRequestInput["decision"]) => {
  if (decision === "approve") {
    return "approved";
  }

  if (decision === "reject") {
    return "rejected";
  }

  return "revision_requested";
};

const proofDbStatusFor = (decision: DecideRequestInput["decision"]) => {
  if (decision === "approve") {
    return "accepted";
  }

  if (decision === "reject") {
    return "rejected";
  }

  return "submitted";
};

const decideCompany = async (
  client: TxClient,
  subject: Extract<RecruitmentSubject, { kind: "company_registration" }>,
  input: DecideRequestInput
) => {
  const { company } = subject;
  const status = statusForDecision(input.decision);
  const managerId = toBigIntId(input.company_managerId);

  if (managerId === null) {
    throw validationError("The reviewer account is invalid.");
  }

  if (company.status !== "pending_verification") {
    throw conflictError(
      "This request holds a decision. Reload the request to read the check."
    );
  }

  const newStatus = companyDbStatusFor(input.decision);
  const dbDecision = companyDecisionFor(input.decision);

  const companyData: {
    status: typeof newStatus;
    statusReason: string | null;
    verifiedAt?: Date;
    verifiedById?: bigint;
  } = {
    status: newStatus,
    statusReason: input.reason,
  };

  if (newStatus === "verified") {
    companyData.verifiedAt = new Date();
    companyData.verifiedById = managerId;
  }

  await client.company.update({
    data: companyData,
    where: { id: company.id },
  });
  await client.companyVerificationReview.create({
    data: {
      companyId: company.id,
      decision: dbDecision,
      newStatus,
      previousStatus: company.status,
      reason: input.reason,
      reviewerId: managerId,
      slug: randomUUID(),
    },
  });

  return status;
};

const decideRepresentative = async (
  client: TxClient,
  subject: Extract<RecruitmentSubject, { kind: "representative_authority" }>,
  input: DecideRequestInput
) => {
  const { representative } = subject;
  const status = statusForDecision(input.decision);

  const proof = await latestCompanyDocument(
    client,
    subject.company.id,
    "proof_of_authority"
  );

  if (representative.status !== "active") {
    throw conflictError(
      "This request holds a decision. Reload the request to read the check."
    );
  }

  await client.companyRepresentative.update({
    data: {
      isAuthorizedRepresentative: input.decision === "approve",
      status: "active",
    },
    where: { id: representative.id },
  });

  if (proof !== null) {
    const proofStatus = proofDbStatusFor(input.decision);

    await client.companyDocument.update({
      data: { reviewFeedback: input.reason, status: proofStatus },
      where: { id: proof.id },
    });
  }

  return status;
};

const companyRowsFor = async (
  db: Database,
  companyId: string | null | undefined
) => {
  const where: Prisma.CompanyWhereInput = { archivedAt: null };

  if (companyId !== null && companyId !== undefined && companyId !== "") {
    where.slug = companyId;
  }

  const companies = await db.company.findMany({
    orderBy: { createdAt: "asc" },
    select: companyFactsSelect,
    where,
  });

  const rows: RecruitmentReviewRow[] = [];

  for (const company of companies) {
    rows.push(await companyRow(db, company));
  }

  return rows;
};

const representativeRowsFor = async (
  db: Database,
  companyId: string | null | undefined
) => {
  const where: Prisma.CompanyRepresentativeWhereInput = {};

  if (companyId !== null && companyId !== undefined && companyId !== "") {
    where.company = { slug: companyId };
  }

  const representatives = await db.companyRepresentative.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      companyId: true,
      createdAt: true,
      email: true,
      fullName: true,
      id: true,
      isAuthorizedRepresentative: true,
      slug: true,
      status: true,
      updatedAt: true,
      userId: true,
    },
    where,
  });

  const rows: RecruitmentReviewRow[] = [];

  for (const representative of representatives) {
    const company = await db.company.findUnique({
      select: companyFactsSelect,
      where: { id: representative.companyId },
    });

    if (company !== null) {
      rows.push(await representativeRow(db, representative, company));
    }
  }

  return rows;
};

export const createPrismaRecruitmentReviewRepository = (db: Database) =>
  ({
    ...company_managerReviewReads(db),

    assignRequest: (input: {
      actorId: string;
      actorRole: string;
      company_managerId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not assign the request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const subject = await requireSubject(tx, input.requestId);
            await openSubject(tx, subject);
            await requireManager(tx, input.company_managerId);
            await appendAuditRow(tx, {
              action: "recruitment.assign",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                company_managerId: input.company_managerId,
                kind: subject.kind,
              },
              outcome: "done",
              targetId: subject.company.slug,
              targetType: "company",
            });

            return await rowForSubject(tx, subject, input.company_managerId);
          }),
      }),

    claimRequest: (input: { company_managerId: string; requestId: string }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not claim the request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const subject = await requireSubject(tx, input.requestId);
            await openSubject(tx, subject);
            await appendAuditRow(tx, {
              action: "recruitment.claim",
              actorId: input.company_managerId,
              actorRole: "company_manager",
              metadata: { kind: subject.kind },
              outcome: "done",
              targetId: subject.company.slug,
              targetType: "company",
            });

            return await rowForSubject(tx, subject, input.company_managerId);
          }),
      }),

    decideRequest: (input: DecideRequestInput) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not decide the request."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const subject = await requireSubject(tx, input.requestId);
            const row = await openSubject(tx, subject);
            const revision = await revisionFor(tx, subject);

            if (revision !== input.expectedRevision) {
              throw conflictError(
                "The request holds another copy. Reload the request before you decide."
              );
            }

            const status =
              subject.kind === "company_registration"
                ? await decideCompany(tx, subject, input)
                : await decideRepresentative(tx, subject, input);

            await appendAuditRow(tx, {
              action: "recruitment.decide",
              actorId: input.company_managerId,
              actorRole: input.actorRole,
              metadata: {
                decision: input.decision,
                decisionItem: input.decisionItem,
                kind: subject.kind,
                revision: row.latestRevision ?? revision,
                status,
              },
              outcome: "done",
              reason: input.reason,
              targetId: subject.company.slug,
              targetType: "company",
            });

            return await rowForSubject(tx, subject);
          }),
      }),

    declareConflict: (input: {
      company_managerId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not declare the conflict."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const subject = await requireSubject(tx, input.requestId);
            await appendAuditRow(tx, {
              action: "recruitment.conflict",
              actorId: input.company_managerId,
              actorRole: "company_manager",
              metadata: { kind: subject.kind },
              outcome: "done",
              targetId: subject.company.slug,
              targetType: "company",
            });

            return await rowForSubject(tx, subject);
          }),
      }),

    getRequest: (id: string) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the request."),
        try: async () => {
          const subject = await resolveRecruitmentSubject(db, id);

          if (subject === null) {
            return null;
          }

          return await rowForSubject(db, subject);
        },
      }),

    listRequests: (query: {
      actorRole: string;
      company_managerId?: string | null;
      companyId?: string | null;
      openOnly: boolean;
    }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the requests."),
        try: async () => {
          const companyRows = await companyRowsFor(db, query.companyId);

          const representativeRows = await representativeRowsFor(
            db,
            query.companyId
          );

          const rows = [...companyRows, ...representativeRows].sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt)
          );

          return query.openOnly
            ? rows.filter((row) => row.closedAt === null)
            : rows;
        },
      }),

    readClearance: (input: { companyId: string; userId: string | null }) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the clearance."),
        try: async () => {
          const company = await requireCompany(db, input.companyId);
          const membership = await membershipFor(db, company, input.userId);
          let representativeReview: RecruitmentSubmissionStatus | null = null;

          if (membership.representative !== null) {
            const proofStatus = await latestProofStatus(db, company.id);
            representativeReview = representativeSubmissionStatus(
              membership.representative,
              proofStatus
            );
          }

          return {
            companyReview: companySubmissionStatus(company),
            companySuspended: company.status === "suspended",
            membershipActive: membership.active,
            representativeReview,
          } satisfies RecruitmentClearance;
        },
      }),

    submitEvidence: (input: SubmitEvidenceInput) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not submit the evidence."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const company = await requireCompany(tx, input.companyId);
            const membership = await membershipFor(tx, company, input.actorId);

            if (!membership.active) {
              throw conflictError(
                "An active company membership is needed to act for the company."
              );
            }

            if (
              input.kind === "representative_authority" &&
              input.membershipId !== null &&
              membership.representative !== null &&
              input.membershipId !== membership.representative.slug
            ) {
              throw conflictError("The request covers another representative.");
            }

            const files = await resolveFiles(tx, input);

            const documentType =
              input.kind === "representative_authority"
                ? "proof_of_authority"
                : "registration";

            const linked = await linkEvidence(tx, company, documentType, files);
            let requestId = company.slug;

            if (input.kind === "representative_authority") {
              const representative = await ensureRepresentative(
                tx,
                company,
                input,
                membership
              );

              requestId = representative.slug;
            } else {
              const companyData: {
                registrationNumber?: string;
                status?: "pending_verification";
                statusReason?: string | null;
              } = {};

              if (input.registrationNumber !== null) {
                companyData.registrationNumber = input.registrationNumber;
              }

              if (
                company.status === "draft" ||
                company.status === "needs_revision" ||
                company.status === "rejected"
              ) {
                companyData.status = "pending_verification";
                companyData.statusReason = null;
              }

              await tx.company.update({
                data: companyData,
                where: { id: company.id },
              });
            }

            await appendAuditRow(tx, {
              action: "recruitment.submit",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: {
                documentCount: input.documentIds.length,
                kind: input.kind,
                revision: linked.revision,
              },
              outcome: "done",
              targetId: company.slug,
              targetType: "company",
            });

            return {
              requestId,
              revision: linked.revision,
              status: "in_review",
              submissionId: linked.lastSlug,
            } satisfies SubmitEvidenceResult;
          }),
      }),
  }) satisfies RecruitmentReviewRepositoryPort;
