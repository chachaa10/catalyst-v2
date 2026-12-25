import { randomUUID } from "node:crypto";

import type { Prisma } from "@catalyst-v2/db/generated";
import type {
  DecideRequestInput,
  RecruitmentClearance,
  RecruitmentReviewRepository as RecruitmentReviewRepositoryKey,
  RecruitmentReviewRow,
  SubmitEvidenceInput,
  SubmitEvidenceResult,
} from "@core/modules/verification/application/ports/recruitment-review-repository";
import {
  isVerificationError,
  verificationConflictError,
  verificationDatabaseError,
  verificationNotFoundError,
  verificationValidationError,
} from "@core/modules/verification/application/verification-errors";
import type { VerificationDatabaseReason } from "@core/modules/verification/application/verification-errors";
import {
  evidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/domain/evidence";
import type { RecruitmentSubmissionStatus } from "@core/modules/verification/domain/recruitment-review";
import { statusForDecision } from "@core/modules/verification/domain/recruitment-review";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";
import type { Schema } from "effect";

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
import { audited } from "./verification-audit";
import {
  actorIdentityRowSchema,
  companyDocumentVersionRowSchema,
  companyFactsSchema,
  fileRowSchema,
  idRowSchema,
  nameRowSchema,
  representativeCreatedSchema,
  representativeFactsSchema,
  slugRowSchema,
} from "./verification-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey.Service;

type TxClient = DatabaseClient;

const asVerificationError = (
  cause: unknown,
  reason: VerificationDatabaseReason
) =>
  isVerificationError(cause) ? cause : verificationDatabaseError(reason, cause);

const reviewerName = async (client: TxClient, reviewerId: bigint | null) => {
  if (reviewerId === null) {
    return null;
  }

  const reviewer = await client.user.findUnique({
    select: { name: true },
    where: { id: reviewerId },
  });

  return reviewer === null ? null : decode(nameRowSchema, reviewer).name;
};

const companyRow = async (client: TxClient, company: CompanyFacts) => {
  const latestDocRow = await client.companyDocument.findFirst({
    orderBy: { versionNo: "desc" },
    select: { createdAt: true, versionNo: true },
    where: { companyId: company.id, documentType: "registration" },
  });

  const latestDoc =
    latestDocRow === null
      ? null
      : decode(companyDocumentVersionRowSchema, latestDocRow);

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
  } satisfies RecruitmentReviewRow;
};

const representativeRow = async (
  client: TxClient,
  representative: RepresentativeFacts,
  company: CompanyFacts
) => {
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
  } satisfies RecruitmentReviewRow;
};

const rowForSubject = async (
  client: TxClient,
  subject: RecruitmentSubject,
  managerOverride: string | null = null
) => {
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
  const queued = await client.verificationRequest.findUnique({
    where: { reference: requestId },
    select: { id: true },
  });

  const subject = await resolveRecruitmentSubject(client, requestId);

  if (subject === null || queued !== null) {
    throw verificationNotFoundError("review_request_not_found");
  }

  return subject;
};

const requireCompany = async (client: TxClient, slug: string) => {
  const company = await findCompanyBySlug(client, slug);

  if (company === null) {
    throw verificationNotFoundError("company_not_found");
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
            role: "auditor",
            status: "active",
          },
        });

  if (manager === null) {
    throw verificationValidationError("choose_an_company_manager");
  }

  return decode(idRowSchema, manager);
};

const isOpenStatus = (status: RecruitmentSubmissionStatus | null) =>
  status === "in_review" || status === "returned";

const resolveFiles = async (client: TxClient, input: SubmitEvidenceInput) => {
  const fileRows = await client.file.findMany({
    select: { id: true, scanStatus: true, slug: true, uploadedById: true },
    where: { slug: { in: [...input.documentIds] } },
  });

  const files = fileRows.map((row) => decode(fileRowSchema, row));

  if (files.length !== new Set(input.documentIds).size) {
    throw verificationValidationError("choose_the_evidence_files_again");
  }

  for (const file of files) {
    if (file.scanStatus !== "clean") {
      throw verificationValidationError("choose_the_evidence_files_again");
    }

    if (file.uploadedById !== toBigIntId(input.actorId)) {
      throw verificationValidationError("attach_only_your_own_evidence_files");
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
    throw verificationValidationError("the_submitting_account_is_invalid");
  }

  const decodedActor = decode(actorIdentityRowSchema, actor);

  return decode(
    representativeCreatedSchema,
    await client.companyRepresentative.create({
      data: {
        companyId: company.id,
        email: decodedActor.email,
        fullName: decodedActor.name,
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
    })
  );
};

const linkEvidence = async (
  client: TxClient,
  company: CompanyFacts,
  documentType: "proof_of_authority" | "registration",
  files: readonly { id: bigint }[]
) => {
  const latest = await latestCompanyDocument(client, company.id, documentType);
  const versionNo = (latest?.versionNo ?? 0) + 1;

  const slugs = await Promise.all(
    files.map(async (file, index) => {
      const created = decode(
        slugRowSchema,
        await client.companyDocument.create({
          data: {
            companyId: company.id,
            documentType,
            fileId: file.id,
            slug: randomUUID(),
            status: "submitted",
            versionNo: versionNo + index,
          },
          select: { slug: true },
        })
      );

      return created.slug;
    })
  );

  return {
    lastSlug: slugs.at(-1) ?? "",
    revision: versionNo - 1 + slugs.length,
  };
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
    throw verificationConflictError(
      "this_request_holds_a_decision_reload_the_request_to_read_the_check"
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
    throw verificationValidationError("the_reviewer_account_is_invalid");
  }

  if (company.status !== "pending_verification") {
    throw verificationConflictError(
      "this_request_holds_a_decision_reload_the_request_to_read_the_check"
    );
  }

  const newStatus = companyDbStatusFor(input.decision);
  const dbDecision = companyDecisionFor(input.decision);

  const companyData: Prisma.CompanyUncheckedUpdateInput =
    newStatus === "verified"
      ? {
          status: newStatus,
          statusReason: input.reason,
          verifiedAt: new Date(),
          verifiedById: managerId,
        }
      : { status: newStatus, statusReason: input.reason };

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
    throw verificationConflictError(
      "this_request_holds_a_decision_reload_the_request_to_read_the_check"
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

const assertCanSubmit = (
  input: SubmitEvidenceInput,
  membership: Awaited<ReturnType<typeof membershipFor>>,
  combinedRegistration: boolean
) => {
  if (combinedRegistration || !membership.active) {
    throw verificationConflictError(
      "an_active_company_membership_is_needed_to_act_for_the_company"
    );
  }

  if (
    input.kind === "representative_authority" &&
    input.membershipId !== null &&
    membership.representative !== null &&
    input.membershipId !== membership.representative.slug
  ) {
    throw verificationConflictError(
      "the_request_covers_another_representative"
    );
  }
};

const applySubmission = async (
  client: TxClient,
  company: CompanyFacts,
  input: SubmitEvidenceInput,
  membership: Awaited<ReturnType<typeof membershipFor>>
) => {
  if (input.kind === "representative_authority") {
    const representative = await ensureRepresentative(
      client,
      company,
      input,
      membership
    );

    return representative.slug;
  }

  const companyData: Prisma.CompanyUpdateInput = {};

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

  await client.company.update({
    data: companyData,
    where: { id: company.id },
  });

  return company.slug;
};

const companyRowsFor = async (
  db: DatabaseClient,
  companyId: string | null | undefined
) => {
  const where: Prisma.CompanyWhereInput = { archivedAt: null };

  if (companyId !== null && companyId !== undefined && companyId !== "") {
    where.slug = companyId;
  }

  const companyRows = await db.company.findMany({
    orderBy: { createdAt: "asc" },
    select: companyFactsSelect,
    where,
  });

  const companies = companyRows.map((row) => decode(companyFactsSchema, row));

  return await Promise.all(
    companies.map(async (company) => await companyRow(db, company))
  );
};

const representativeRowsFor = async (
  db: DatabaseClient,
  companyId: string | null | undefined
) => {
  const where: Prisma.CompanyRepresentativeWhereInput = {};

  if (companyId !== null && companyId !== undefined && companyId !== "") {
    where.company = { slug: companyId };
  }

  const representativeRows = await db.companyRepresentative.findMany({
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

  const representatives = representativeRows.map((row) =>
    decode(representativeFactsSchema, row)
  );

  const rows = await Promise.all(
    representatives.map(async (representative) => {
      const companyRecord = await db.company.findUnique({
        select: companyFactsSelect,
        where: { id: representative.companyId },
      });

      const company =
        companyRecord === null
          ? null
          : decode(companyFactsSchema, companyRecord);

      return company === null
        ? []
        : [await representativeRow(db, representative, company)];
    })
  );

  return rows.flat();
};

const createRecruitmentReviewRepositoryFor = (db: DatabaseClient) =>
  ({
    ...company_managerReviewReads(db),

    assignRequest: (input: {
      actorId: string;
      actorRole: string;
      company_managerId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_assign_the_request"),
        try: async () =>
          await (async () => {
            const subject = await requireSubject(db, input.requestId);
            await openSubject(db, subject);
            await requireManager(db, input.company_managerId);

            return audited(
              await rowForSubject(db, subject, input.company_managerId),
              [
                {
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
                },
              ]
            );
          })(),
      }),

    claimRequest: (input: { company_managerId: string; requestId: string }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_claim_the_request"),
        try: async () =>
          await (async () => {
            const subject = await requireSubject(db, input.requestId);
            await openSubject(db, subject);

            return audited(
              await rowForSubject(db, subject, input.company_managerId),
              [
                {
                  action: "recruitment.claim",
                  actorId: input.company_managerId,
                  actorRole: "auditor",
                  metadata: { kind: subject.kind },
                  outcome: "done",
                  targetId: subject.company.slug,
                  targetType: "company",
                },
              ]
            );
          })(),
      }),

    decideRequest: (input: DecideRequestInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_decide_the_request"),
        try: async () =>
          await (async () => {
            const subject = await requireSubject(db, input.requestId);
            const row = await openSubject(db, subject);
            const revision = await revisionFor(db, subject);

            if (revision !== input.expectedRevision) {
              throw verificationConflictError(
                "the_request_holds_another_copy_reload_the_request_before_you_decide"
              );
            }

            const status =
              subject.kind === "company_registration"
                ? await decideCompany(db, subject, input)
                : await decideRepresentative(db, subject, input);

            return audited(await rowForSubject(db, subject), [
              {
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
              },
            ]);
          })(),
      }),

    declareConflict: (input: {
      company_managerId: string;
      requestId: string;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_declare_the_conflict"),
        try: async () =>
          await (async () => {
            const subject = await requireSubject(db, input.requestId);

            return audited(await rowForSubject(db, subject), [
              {
                action: "recruitment.conflict",
                actorId: input.company_managerId,
                actorRole: "auditor",
                metadata: { kind: subject.kind },
                outcome: "done",
                targetId: subject.company.slug,
                targetType: "company",
              },
            ]);
          })(),
      }),

    getRequest: (id: string) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_read_the_request"),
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
        catch: (cause) =>
          asVerificationError(cause, "could_not_read_the_requests"),
        try: async () => {
          const companyRows = await companyRowsFor(db, query.companyId);

          const representativeRows = await representativeRowsFor(
            db,
            query.companyId
          );

          const rows = [...companyRows, ...representativeRows].toSorted(
            (a, b) => a.createdAt.localeCompare(b.createdAt)
          );

          if (query.actorRole === "auditor") {
            const assignments = await db.verificationRequest.findMany({
              where: {
                ownerId: BigInt(query.company_managerId ?? 0),
                completedAt: null,
              },
              select: { reference: true },
            });

            const owned = new Set(assignments.map((entry) => entry.reference));

            return rows.filter((row) => owned.has(row.id));
          }

          return query.openOnly
            ? rows.filter((row) => row.closedAt === null)
            : rows;
        },
      }),

    readClearance: (input: {
      companyId: string;
      today: Date;
      userId: string | null;
    }) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_read_the_clearance"),
        try: async () => {
          const company = await requireCompany(db, input.companyId);
          const membership = await membershipFor(db, company, input.userId);

          const obligations = await db.evidenceObligation.findMany({
            where: { companyId: company.id },
            select: {
              corrections: true,
              expiry: true,
              extensionStart: true,
              pending: true,
              required: true,
              submitted: true,
            },
          });

          const today = evidenceToday(input.today);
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
            companyVacant: company.vacantAt !== null,
            evidenceRestricted: obligations.some((item) =>
              evidenceRestrictedAt(item, today)
            ),
            membershipActive: membership.active,
            representativeReview,
          } satisfies RecruitmentClearance;
        },
      }),

    submitEvidence: (input: SubmitEvidenceInput) =>
      Effect.tryPromise({
        catch: (cause) =>
          asVerificationError(cause, "could_not_submit_the_evidence"),
        try: async () =>
          await (async () => {
            const company = await requireCompany(db, input.companyId);
            const membership = await membershipFor(db, company, input.actorId);

            const combined = await db.registrationVersion.findFirst({
              where: { companyId: company.id },
              select: { id: true },
            });

            assertCanSubmit(input, membership, combined !== null);

            const files = await resolveFiles(db, input);

            const documentType =
              input.kind === "representative_authority"
                ? "proof_of_authority"
                : "registration";

            const linked = await linkEvidence(db, company, documentType, files);

            const requestId = await applySubmission(
              db,
              company,
              input,
              membership
            );

            if (input.kind === "company_registration") {
              const facts = await db.company.findUniqueOrThrow({
                where: { id: company.id },
                select: {
                  institutionId: true,
                  registeredName: true,
                  industry: true,
                },
              });

              const applicantId = BigInt(input.actorId);
              await db.verificationRequest.upsert({
                where: { reference: requestId },
                update: {},
                create: {
                  reference: requestId,
                  applicantId,
                  institutionId: facts.institutionId,
                  companyName: facts.registeredName,
                  industry: facts.industry,
                  organizationType: "Not provided",
                  city: "Not provided",
                  province: "Not provided",
                  kind: "registration",
                  missing: ["Representative authority"],
                  duplicates: [],
                  events: {
                    create: { action: "submit", actorId: applicantId },
                  },
                },
              });
            }

            return audited(
              {
                requestId,
                revision: linked.revision,
                status: "in_review",
                submissionId: linked.lastSlug,
              } satisfies SubmitEvidenceResult,
              [
                {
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
                },
              ]
            );
          })(),
      }),
  }) satisfies RecruitmentReviewRepositoryPort;

const runOnRepository = <A, E>(
  use: (repository: RecruitmentReviewRepositoryPort) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createRecruitmentReviewRepositoryFor(db)));

export const createPrismaRecruitmentReviewRepository = () => {
  const repository: RecruitmentReviewRepositoryPort = {
    assignRequest: (input) =>
      runOnRepository((repo) => repo.assignRequest(input)),
    claimRequest: (input) =>
      runOnRepository((repo) => repo.claimRequest(input)),
    decideRequest: (input) =>
      runOnRepository((repo) => repo.decideRequest(input)),
    declareConflict: (input) =>
      runOnRepository((repo) => repo.declareConflict(input)),
    getRequest: (id) => runOnRepository((repo) => repo.getRequest(id)),
    listRequests: (query) =>
      runOnRepository((repo) => repo.listRequests(query)),
    readClearance: (input) =>
      runOnRepository((repo) => repo.readClearance(input)),
    submitEvidence: (input) =>
      runOnRepository((repo) => repo.submitEvidence(input)),
    readCompanyManagerDetail: (input) =>
      runOnRepository((repo) => repo.readCompanyManagerDetail(input)),
    readCompanyManagerEvidence: (input) =>
      runOnRepository((repo) => repo.readCompanyManagerEvidence(input)),
  };

  return repository;
};
