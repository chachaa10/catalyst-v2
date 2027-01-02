import { randomUUID } from "node:crypto";

import type { DatabaseClient } from "@catalyst-v2/db";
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
  evidenceDateFromInput,
  evidenceRestrictedAt,
  evidenceToday,
} from "@core/modules/verification/domain/evidence";
import type { RecruitmentSubmissionStatus } from "@core/modules/verification/domain/recruitment-review";
import { statusForDecision } from "@core/modules/verification/domain/recruitment-review";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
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
  representativeFactsSelect,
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
  companyListDocumentRowSchema,
  companyReviewerBatchRowSchema,
  fileRowSchema,
  idRowSchema,
  nameRowSchema,
  representativeCreatedSchema,
  representativeFactsSchema,
  slugRowSchema,
  userIdNameRowSchema,
} from "./verification-row-schemas";

const decode = <A, E>(schema: Schema.Codec<A, E>, row: E) =>
  Result.getOrThrow(decodeRowResult(schema, row));

type RecruitmentReviewRepositoryPort =
  typeof RecruitmentReviewRepositoryKey.Service;

type TxClient = DatabaseClient;

interface CompanyVerificationUpdate {
  registrationNumber?: string | null;
  status?: "pending_verification";
  statusReason?: null;
}

const asVerificationError = (
  cause: unknown,
  reason: VerificationDatabaseReason
) =>
  isVerificationError(cause) ? cause : verificationDatabaseError(reason, cause);

const reviewerName = async (client: TxClient, reviewerId: bigint | null) => {
  if (reviewerId === null) {
    return null;
  }

  const reviewer = await client.orm.public.User.select("name")
    .where({ id: reviewerId })
    .first();

  return reviewer === null ? null : decode(nameRowSchema, reviewer).name;
};

const companyRow = async (client: TxClient, company: CompanyFacts) => {
  const latestDocRow = await client.orm.public.CompanyDocument.select(
    "createdAt",
    "versionNo"
  )
    .where({ companyId: company.id, documentType: "registration" })
    .orderBy((d) => d.versionNo.desc())
    .first();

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
  const queued = await client.orm.public.VerificationRequest.select("id")
    .where({ reference: requestId })
    .first();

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
      : await client.orm.public.User.select("id")
          .where({
            archivedAt: null,
            id: managerIdBigInt,
            role: "auditor",
            status: "active",
          })
          .first();

  if (manager === null) {
    throw verificationValidationError("choose_an_company_manager");
  }

  return decode(idRowSchema, manager);
};

const isOpenStatus = (status: RecruitmentSubmissionStatus | null) =>
  status === "in_review" || status === "returned";

const resolveFiles = async (client: TxClient, input: SubmitEvidenceInput) => {
  const fileRows = await client.orm.public.File.select(
    "id",
    "scanStatus",
    "slug",
    "uploadedById"
  )
    .where((f) => f.slug.in([...input.documentIds]))
    .all();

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
      : await client.orm.public.User.select("email", "name")
          .where({ id: actorId })
          .first();

  if (actor === null || actorId === null) {
    throw verificationValidationError("the_submitting_account_is_invalid");
  }

  const decodedActor = decode(actorIdentityRowSchema, actor);

  return decode(
    representativeCreatedSchema,
    await client.orm.public.CompanyRepresentative.select(
      "companyId",
      "createdAt",
      "email",
      "fullName",
      "id",
      "isAuthorizedRepresentative",
      "slug",
      "status",
      "updatedAt",
      "userId"
    ).create({
      companyId: company.id,
      email: decodedActor.email,
      fullName: decodedActor.name,
      slug: randomUUID(),
      userId: actorId,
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
        await client.orm.public.CompanyDocument.select("slug").create({
          companyId: company.id,
          documentType,
          fileId: file.id,
          slug: randomUUID(),
          status: "submitted",
          versionNo: versionNo + index,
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

  const companyData: {
    status: "verified" | "rejected" | "needs_revision";
    statusReason: string | null;
    verifiedAt?: Date;
    verifiedById?: bigint;
  } =
    newStatus === "verified"
      ? {
          status: newStatus,
          statusReason: input.reason,
          verifiedAt: new Date(),
          verifiedById: managerId,
        }
      : { status: newStatus, statusReason: input.reason };

  await client.orm.public.Company.where({ id: company.id }).updateFirst(
    companyData
  );
  await client.orm.public.CompanyVerificationReview.create({
    companyId: company.id,
    decision: dbDecision,
    newStatus,
    previousStatus: company.status,
    reason: input.reason,
    reviewerId: managerId,
    slug: randomUUID(),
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

  await client.orm.public.CompanyRepresentative.where({
    id: representative.id,
  }).updateFirst({
    isAuthorizedRepresentative: input.decision === "approve",
    status: "active",
  });

  if (proof !== null) {
    const proofStatus = proofDbStatusFor(input.decision);

    await client.orm.public.CompanyDocument.where({ id: proof.id }).updateFirst(
      { reviewFeedback: input.reason, status: proofStatus }
    );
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

  const companyData: CompanyVerificationUpdate = {};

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

  await client.orm.public.Company.where({ id: company.id }).updateFirst(
    companyData
  );

  return company.slug;
};

type ListDocumentRow = Schema.Schema.Type<typeof companyListDocumentRowSchema>;

const ownedReferencesFor = async (
  db: DatabaseClient,
  companyManagerId: string | null | undefined
) => {
  const assignments = await db.orm.public.VerificationRequest.select(
    "reference"
  )
    .where({
      ownerId: BigInt(companyManagerId ?? 0),
      completedAt: null,
    })
    .all();

  return new Set(assignments.map((entry) => entry.reference));
};

const listCompaniesFor = async (
  db: DatabaseClient,
  companyId: string | null | undefined
) => {
  if (companyId === null) {
    return [];
  }

  const rows = await db.orm.public.Company.select(...companyFactsSelect)
    .where({ archivedAt: null })
    .with((q) =>
      companyId === undefined || companyId === ""
        ? undefined
        : q.where({ slug: companyId })
    )
    .orderBy((c) => c.createdAt.asc())
    .all();

  return rows.map((row) => decode(companyFactsSchema, row));
};

const listCompaniesByIdsFor = async (
  db: DatabaseClient,
  companyIds: readonly bigint[]
) => {
  if (companyIds.length === 0) {
    return [];
  }

  const rows = await db.orm.public.Company.select(...companyFactsSelect)
    .where((c) => c.id.in([...companyIds]))
    .all();

  return rows.map((row) => decode(companyFactsSchema, row));
};

const listRepresentativesFor = async (
  db: DatabaseClient,
  companyId: string | null | undefined
) => {
  const rows = await db.orm.public.CompanyRepresentative.select(
    ...representativeFactsSelect
  )
    .with((q) =>
      companyId !== null && companyId !== undefined && companyId !== ""
        ? q.where((r) => r.company.some((c) => c.slug.eq(companyId)))
        : undefined
    )
    .orderBy((r) => r.createdAt.asc())
    .all();

  return rows.map((row) => decode(representativeFactsSchema, row));
};

const latestDocumentsFor = async (
  db: DatabaseClient,
  companyIds: readonly bigint[]
) => {
  const latest = new Map<
    string,
    Partial<Record<ListDocumentRow["documentType"], ListDocumentRow>>
  >();

  if (companyIds.length === 0) {
    return latest;
  }

  const rows = await db.orm.public.CompanyDocument.select(
    "companyId",
    "createdAt",
    "documentType",
    "reviewFeedback",
    "status",
    "updatedAt",
    "versionNo"
  )
    .where((d) => d.companyId.in([...companyIds]))
    .where((d) => d.documentType.in(["registration", "proof_of_authority"]))
    .orderBy((d) => d.versionNo.desc())
    .all();

  for (const row of rows) {
    const document = decode(companyListDocumentRowSchema, row);
    const key = String(document.companyId);
    const existing = latest.get(key) ?? {};

    if (existing[document.documentType] === undefined) {
      existing[document.documentType] = document;
      latest.set(key, existing);
    }
  }

  return latest;
};

const latestReviewerIdsFor = async (
  db: DatabaseClient,
  companyIds: readonly bigint[]
) => {
  const latest = new Map<string, bigint>();

  if (companyIds.length === 0) {
    return latest;
  }

  const rows = await db.orm.public.CompanyVerificationReview.select(
    "companyId",
    "reviewerId"
  )
    .where((r) => r.companyId.in([...companyIds]))
    .orderBy((r) => r.createdAt.desc())
    .all();

  for (const row of rows) {
    const review = decode(companyReviewerBatchRowSchema, row);
    const key = String(review.companyId);

    if (!latest.has(key)) {
      latest.set(key, review.reviewerId);
    }
  }

  return latest;
};

const reviewerNamesFor = async (
  db: DatabaseClient,
  reviewerIds: readonly bigint[]
) => {
  const unique = [
    ...new Map(reviewerIds.map((id) => [String(id), id])).values(),
  ];

  if (unique.length === 0) {
    return new Map<string, string>();
  }

  const rows = await db.orm.public.User.select("id", "name")
    .where((u) => u.id.in(unique))
    .all();

  return new Map(
    rows
      .map((row) => decode(userIdNameRowSchema, row))
      .map((row) => [String(row.id), row.name])
  );
};

const listRowsFor = async (
  db: DatabaseClient,
  query: {
    actorRole: string;
    company_managerId?: string | null;
    companyId?: string | null;
    openOnly: boolean;
  }
) => {
  const owned =
    query.actorRole === "auditor"
      ? await ownedReferencesFor(db, query.company_managerId)
      : null;

  if (owned !== null && owned.size === 0) {
    return [];
  }

  const [allCompanies, allRepresentatives] = await Promise.all([
    listCompaniesFor(db, query.companyId),
    listRepresentativesFor(db, query.companyId),
  ]);

  const companies =
    owned === null
      ? allCompanies
      : allCompanies.filter((company) => owned.has(company.slug));

  const representatives =
    owned === null
      ? allRepresentatives
      : allRepresentatives.filter((representative) =>
          owned.has(representative.slug)
        );

  const companyById = new Map(
    companies.map((company) => [String(company.id), company])
  );

  const representativeCompanyIds = [
    ...new Map(
      representatives.map((representative) => [
        String(representative.companyId),
        representative.companyId,
      ])
    ).values(),
  ];

  const missingCompanyIds = representativeCompanyIds.filter(
    (companyId) => !companyById.has(String(companyId))
  );

  const documentCompanyIds = [
    ...new Map(
      [
        ...companies.map((company) => company.id),
        ...representativeCompanyIds,
      ].map((companyId) => [String(companyId), companyId])
    ).values(),
  ];

  const [representativeCompanies, documents, reviewerIds] = await Promise.all([
    listCompaniesByIdsFor(db, missingCompanyIds),
    latestDocumentsFor(db, documentCompanyIds),
    latestReviewerIdsFor(
      db,
      companies.map((company) => company.id)
    ),
  ]);

  for (const company of representativeCompanies) {
    companyById.set(String(company.id), company);
  }

  const names = await reviewerNamesFor(db, [...reviewerIds.values()]);

  const companyRows = companies.map((company) => {
    const latestDoc = documents.get(String(company.id))?.registration ?? null;
    const reviewerId = reviewerIds.get(String(company.id)) ?? null;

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
      kind: "company_registration",
      latestRevision: latestDoc?.versionNo ?? null,
      latestStatus: companySubmissionStatus(company),
      membershipId: null,
      registrationNumber: company.registrationNumber,
      submittedAt:
        latestDoc === null ? null : latestDoc.createdAt.toISOString(),
    } satisfies RecruitmentReviewRow;
  });

  const representativeRows = representatives.flatMap((representative) => {
    const company = companyById.get(String(representative.companyId));

    if (company === undefined) {
      return [];
    }

    const proof = documents.get(String(company.id))?.proof_of_authority ?? null;

    const status = representativeSubmissionStatus(
      representative,
      proof?.status ?? null
    );

    const closed = status === "approved" || status === "rejected";

    return [
      {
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
      } satisfies RecruitmentReviewRow,
    ];
  });

  const rows = [...companyRows, ...representativeRows].toSorted((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  if (query.actorRole === "auditor") {
    return rows.filter((row) => owned?.has(row.id) ?? false);
  }

  return query.openOnly ? rows.filter((row) => row.closedAt === null) : rows;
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
        try: async () => await listRowsFor(db, query),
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

          const obligations = await db.orm.public.EvidenceObligation.select(
            "corrections",
            "expiry",
            "extensionStart",
            "pending",
            "required",
            "submitted"
          )
            .where({ companyId: company.id })
            .all();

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
              evidenceRestrictedAt(
                {
                  corrections: item.corrections,
                  expiry: evidenceDateFromInput(item.expiry ?? ""),
                  extensionStart: evidenceDateFromInput(
                    item.extensionStart ?? ""
                  ),
                  pending: item.pending,
                  required: item.required,
                  submitted: evidenceDateFromInput(item.submitted ?? ""),
                },
                today
              )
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

            const combined = await db.orm.public.RegistrationVersion.select(
              "id"
            )
              .where({ companyId: company.id })
              .first();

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
              const facts = await db.orm.public.Company.select(
                "institutionId",
                "registeredName",
                "industry"
              )
                .where({ id: company.id })
                .firstOrThrow();

              const applicantId = BigInt(input.actorId);

              const inserted =
                await db.orm.public.VerificationRequest.createAll(
                  [
                    {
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
                    },
                  ],
                  { onConflict: "skip", conflictOn: ["reference"] }
                );

              if (inserted.length > 0) {
                await db.orm.public.VerificationEvent.create({
                  action: "submit",
                  actorId: applicantId,
                  reference: requestId,
                });
              }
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
  };

  return repository;
};
