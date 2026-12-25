import type { AuditInput } from "@core/modules/audit/audit.public";
import type {
  CompanyManagerReviewDetail,
  RecruitmentReviewRepository as RecruitmentReviewRepositoryKey,
  RecruitmentReviewRow,
} from "@core/modules/verification/application/ports/recruitment-review-repository";
import { verificationDatabaseError } from "@core/modules/verification/application/verification-errors";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Result } from "effect";
import type { Schema } from "effect";

import {
  companyClosed,
  companySubmissionStatus,
  documentSubmissionStatus,
  latestProofStatus,
  latestReviewerId,
  representativeFactsSelect,
  representativeSubmissionStatus,
  resolveRecruitmentSubject,
} from "./prisma-recruitment-review-guards.js";
import type { RecruitmentSubject } from "./prisma-recruitment-review-guards.js";
import { audited } from "./verification-audit";
import {
  companyDocumentVersionRowSchema,
  documentHistoryRowSchema,
  evidenceFileRowSchema,
  latestCompanyDocumentSchema,
  ownerIdentityRowSchema,
  representativeDocumentRowSchema,
  representativeFactsSchema,
  reviewHistoryRowSchema,
  userIdNameRowSchema,
} from "./verification-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

export {
  companyFactsSelect,
  findCompanyBySlug,
} from "./prisma-recruitment-review-guards.js";

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey.Service;

const historyActionForReview = (decision: string) => {
  if (decision === "approved" || decision === "reactivated") {
    return "approved" as const;
  }

  if (decision === "revision_requested") {
    return "returned" as const;
  }

  return "rejected" as const;
};

const namesFor = async (db: DatabaseClient, ids: readonly bigint[]) => {
  const unique = [...new Set(ids)];

  if (unique.length === 0) {
    return new Map<string, string>();
  }

  const rows = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: unique } },
  });

  return new Map(
    rows
      .map((row) => decode(userIdNameRowSchema, row))
      .map((row) => [String(row.id), row.name])
  );
};

type RepresentativeSubject = Extract<
  RecruitmentSubject,
  { kind: "representative_authority" }
>;

type CompanySubject = Extract<
  RecruitmentSubject,
  { kind: "company_registration" }
>;

const buildRepresentativeRow = async (
  db: DatabaseClient,
  subject: RepresentativeSubject
) => {
  const { company, representative } = subject;
  const proofStatus = await latestProofStatus(db, company.id);

  const latestProofRow = await db.companyDocument.findFirst({
    orderBy: { versionNo: "desc" },
    select: { createdAt: true, reviewFeedback: true, versionNo: true },
    where: { companyId: company.id, documentType: "proof_of_authority" },
  });

  const latestProof =
    latestProofRow === null
      ? null
      : decode(latestCompanyDocumentSchema, latestProofRow);

  const status = representativeSubmissionStatus(representative, proofStatus);
  const closed = status === "approved" || status === "rejected";

  return {
    company_managerId: null,
    company_managerName: null,
    closedAt: closed ? representative.updatedAt.toISOString() : null,
    companyId: company.slug,
    companyName: company.registeredName,
    conflicted: false,
    createdAt: representative.createdAt.toISOString(),
    decisionReason: latestProof?.reviewFeedback ?? null,
    id: representative.slug,
    kind: subject.kind,
    latestRevision: latestProof?.versionNo ?? null,
    latestStatus: status,
    membershipId: representative.slug,
    registrationNumber: company.registrationNumber,
    submittedAt: latestProof?.createdAt.toISOString() ?? null,
  } satisfies RecruitmentReviewRow;
};

const buildCompanyRow = async (
  db: DatabaseClient,
  subject: CompanySubject,
  names: ReadonlyMap<string, string>
) => {
  const { company } = subject;

  const latestDocRow = await db.companyDocument.findFirst({
    orderBy: { versionNo: "desc" },
    select: { createdAt: true, versionNo: true },
    where: { companyId: company.id, documentType: "registration" },
  });

  const latestDoc =
    latestDocRow === null
      ? null
      : decode(companyDocumentVersionRowSchema, latestDocRow);

  const reviewerId = await latestReviewerId(db, company.id);

  return {
    company_managerId: reviewerId === null ? null : String(reviewerId),
    company_managerName:
      reviewerId === null ? null : (names.get(String(reviewerId)) ?? null),
    closedAt: companyClosed(company) ? company.updatedAt.toISOString() : null,
    companyId: company.slug,
    companyName: company.registeredName,
    conflicted: false,
    createdAt: company.createdAt.toISOString(),
    decisionReason: company.statusReason,
    id: company.slug,
    kind: subject.kind,
    latestRevision: latestDoc?.versionNo ?? null,
    latestStatus: companySubmissionStatus(company),
    membershipId: null,
    registrationNumber: company.registrationNumber,
    submittedAt: latestDoc?.createdAt.toISOString() ?? null,
  } satisfies RecruitmentReviewRow;
};

const buildRow = async (
  db: DatabaseClient,
  subject: RecruitmentSubject,
  names: ReadonlyMap<string, string>
) =>
  subject.kind === "representative_authority"
    ? await buildRepresentativeRow(db, subject)
    : await buildCompanyRow(db, subject, names);

const evidenceFor = async (db: DatabaseClient, subject: RecruitmentSubject) => {
  const documentType =
    subject.kind === "representative_authority"
      ? "proof_of_authority"
      : "registration";

  const documentRows = await db.companyDocument.findMany({
    orderBy: { versionNo: "asc" },
    select: {
      createdAt: true,
      file: {
        select: {
          originalFilename: true,
          sizeBytes: true,
          slug: true,
          uploadedById: true,
        },
      },
      status: true,
      versionNo: true,
    },
    where: { companyId: subject.company.id, documentType },
  });

  const documents = documentRows.map((row) =>
    decode(representativeDocumentRowSchema, row)
  );

  return documents
    .filter((document) => {
      if (subject.kind !== "representative_authority") {
        return true;
      }

      const representativeUserId = subject.representative.userId;

      return (
        representativeUserId === null ||
        document.file.uploadedById === representativeUserId
      );
    })
    .map(
      (document) =>
        ({
          id: document.file.slug,
          fileName: document.file.originalFilename,
          sizeBytes: Number(document.file.sizeBytes),
          revision: document.versionNo,
          status: documentSubmissionStatus(document.status),
        }) satisfies CompanyManagerReviewDetail["evidence"][number]
    );
};

const documentHistory = async (
  db: DatabaseClient,
  subject: RecruitmentSubject,
  names: ReadonlyMap<string, string>
) => {
  const history: CompanyManagerReviewDetail["history"] = [];

  const documentType =
    subject.kind === "representative_authority"
      ? "proof_of_authority"
      : "registration";

  const documentRows = await db.companyDocument.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      file: { select: { uploadedById: true } },
      reviewFeedback: true,
      slug: true,
      status: true,
      updatedAt: true,
    },
    where: { companyId: subject.company.id, documentType },
  });

  const documents = documentRows.map((row) =>
    decode(documentHistoryRowSchema, row)
  );

  for (const document of documents) {
    history.push({
      action: "submitted",
      actorName: names.get(String(document.file.uploadedById)) ?? null,
      at: document.createdAt.toISOString(),
      id: `${document.slug}:submitted`,
      reason: null,
    });

    if (document.status === "accepted" || document.status === "rejected") {
      history.push({
        action:
          document.status === "accepted"
            ? ("approved" as const)
            : ("rejected" as const),
        actorName: null,
        at: document.updatedAt.toISOString(),
        id: `${document.slug}:decided`,
        reason: document.reviewFeedback,
      });
    }
  }

  return history;
};

const companyReviewHistory = async (
  db: DatabaseClient,
  subject: RecruitmentSubject,
  names: ReadonlyMap<string, string>
) => {
  if (subject.kind !== "company_registration") {
    return [];
  }

  const reviewRows = await db.companyVerificationReview.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      decision: true,
      reason: true,
      reviewerId: true,
      slug: true,
    },
    where: { companyId: subject.company.id },
  });

  const reviews = reviewRows.map((row) => decode(reviewHistoryRowSchema, row));

  return reviews.map((review) => ({
    action: historyActionForReview(review.decision),
    actorName: names.get(String(review.reviewerId)) ?? null,
    at: review.createdAt.toISOString(),
    id: `${review.slug}:decided`,
    reason: review.reason,
  }));
};

const historyFor = async (
  db: DatabaseClient,
  subject: RecruitmentSubject,
  names: ReadonlyMap<string, string>
) => {
  const documents = await documentHistory(db, subject, names);
  const reviews = await companyReviewHistory(db, subject, names);

  return [...documents, ...reviews].toSorted((a, b) =>
    a.at.localeCompare(b.at)
  );
};

const ownerIdentity = async (db: DatabaseClient, subject: CompanySubject) => {
  const ownerId =
    subject.company.employerUserId ?? subject.company.submittedById;

  if (ownerId === null) {
    return { representativeEmail: null, representativeName: null };
  }

  const ownerRow = await db.user.findUnique({
    select: { email: true, name: true },
    where: { id: ownerId },
  });

  const owner =
    ownerRow === null ? null : decode(ownerIdentityRowSchema, ownerRow);

  return {
    representativeEmail: owner?.email ?? null,
    representativeName: owner?.name ?? null,
  };
};

const companyIdentity = async (db: DatabaseClient, subject: CompanySubject) => {
  const representativeRow = await db.companyRepresentative.findFirst({
    orderBy: { createdAt: "asc" },
    select: representativeFactsSelect,
    where: { companyId: subject.company.id, status: "active" },
  });

  const representative =
    representativeRow === null
      ? null
      : decode(representativeFactsSchema, representativeRow);

  if (representative !== null) {
    return {
      representativeEmail: representative.email,
      representativeName: representative.fullName,
    };
  }

  return await ownerIdentity(db, subject);
};

const representativeIdentity = async (
  db: DatabaseClient,
  subject: RecruitmentSubject
) => {
  if (subject.kind === "representative_authority") {
    return {
      representativeEmail: subject.representative.email,
      representativeName: subject.representative.fullName,
    };
  }

  return await companyIdentity(db, subject);
};

const assigned = async (
  db: DatabaseClient,
  reference: string,
  actorId: string
) => {
  const ownerId = BigInt(actorId);

  const owner = await db.user.findFirst({
    where: { id: ownerId, status: "active", role: "auditor", banned: false },
    select: { institutionId: true },
  });

  if (!owner || owner.institutionId === null) {
    return false;
  }

  const entry = await db.verificationRequest.findFirst({
    where: {
      reference,
      institutionId: owner.institutionId,
      ownerId,
      completedAt: null,
      activityAt: { gt: new Date(Date.now() - 5 * 86_400_000) },
    },
    select: { id: true },
  });

  return entry !== null;
};

const requestDetail = async (db: DatabaseClient, requestId: string) => {
  const subject = await resolveRecruitmentSubject(db, requestId);

  if (subject === null) {
    return null;
  }

  const reviewerId = await latestReviewerId(db, subject.company.id);
  const ids: bigint[] = [];

  if (reviewerId !== null) {
    ids.push(reviewerId);
  }

  if (subject.company.submittedById !== null) {
    ids.push(subject.company.submittedById);
  }

  if (subject.company.employerUserId !== null) {
    ids.push(subject.company.employerUserId);
  }

  if (
    subject.kind === "representative_authority" &&
    subject.representative.userId !== null
  ) {
    ids.push(subject.representative.userId);
  }

  const names = await namesFor(db, ids);
  const row = await buildRow(db, subject, names);
  const evidence = await evidenceFor(db, subject);
  const history = await historyFor(db, subject, names);
  const identity = await representativeIdentity(db, subject);

  return {
    evidence,
    history,
    legalName: subject.company.registeredName,
    representativeEmail: identity.representativeEmail,
    representativeName: identity.representativeName,
    row,
  } satisfies CompanyManagerReviewDetail;
};

const evidenceFileFor = async (
  db: DatabaseClient,
  company_managerId: string,
  documentId: string,
  requestId: string
) => {
  const subject = await resolveRecruitmentSubject(db, requestId);

  if (subject === null) {
    return audited(null, []);
  }

  const documentType =
    subject.kind === "representative_authority"
      ? "proof_of_authority"
      : "registration";

  const documentRow = await db.companyDocument.findFirst({
    select: {
      file: {
        select: {
          mimeType: true,
          originalFilename: true,
          scanStatus: true,
          slug: true,
          storageKey: true,
        },
      },
    },
    where: {
      companyId: subject.company.id,
      documentType,
      file: { slug: documentId },
    },
  });

  if (documentRow === null) {
    return audited(null, []);
  }

  const { file } = decode(evidenceFileRowSchema, documentRow);

  if (file.scanStatus !== "clean") {
    return audited(null, []);
  }

  const auditEvents: AuditInput[] = [
    {
      action: "company_document.read",
      actorId: company_managerId,
      actorRole: "auditor",
      metadata: { reviewRequestId: requestId },
      outcome: "done",
      targetId: file.slug,
      targetType: "file",
    },
  ];

  return audited(
    {
      contentType: file.mimeType,
      fileName: file.originalFilename,
      storageKey: file.storageKey,
    },
    auditEvents
  );
};

export const company_managerReviewReads = (db: DatabaseClient) =>
  ({
    readCompanyManagerDetail: ({
      company_managerId,
      requestId,
    }: {
      company_managerId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: () =>
          verificationDatabaseError("could_not_read_the_review_request"),
        try: async () =>
          (await assigned(db, requestId, company_managerId))
            ? await requestDetail(db, requestId)
            : null,
      }),
    readCompanyManagerEvidence: ({
      company_managerId,
      documentId,
      requestId,
    }: {
      company_managerId: string;
      documentId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: () =>
          verificationDatabaseError("could_not_read_the_evidence_file"),
        try: async () =>
          (await assigned(db, requestId, company_managerId))
            ? await evidenceFileFor(
                db,
                company_managerId,
                documentId,
                requestId
              )
            : audited(null, []),
      }),
  }) satisfies Pick<
    RecruitmentReviewRepositoryPort,
    "readCompanyManagerDetail" | "readCompanyManagerEvidence"
  >;
