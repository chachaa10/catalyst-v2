import { randomUUID } from "node:crypto";

import type {
  ApplicationStatus as DbApplicationStatus,
  PlacementStatus as DbPlacementStatus,
  Prisma,
} from "@catalyst-v2/db/generated";
import type { ApplicationDatabaseReason } from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationForbiddenError,
  applicationNotFoundError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { ApplicationReviewPortContract } from "@core/modules/applications/application/ports/application-review-port";
import type { ApplicationSubmissionPortContract } from "@core/modules/applications/application/ports/application-submission-port";
import type {
  ApplicationAuditEvent,
  ApplicationsQuery,
  BulkReviewDecisionInput,
  BulkReviewOutcome,
  BulkReviewResultItem,
} from "@core/modules/applications/application/ports/applications-ports";
import type { OfferManagementPortContract } from "@core/modules/applications/application/ports/offer-management-port";
import type { PostingTakedownPortContract } from "@core/modules/applications/application/ports/posting-takedown-port";
import type { StudentApplicationPortContract } from "@core/modules/applications/application/ports/student-application-port";
import type {
  RecordedDocumentUpload,
  StudentDocumentPortContract,
} from "@core/modules/applications/application/ports/student-document-port";
import type { StudentOfferPortContract } from "@core/modules/applications/application/ports/student-offer-port";
import type {
  ApplicationDetail,
  ApplicationRow,
  StudentApplicationRequirement,
} from "@core/modules/applications/domain/application";
import {
  applicationChecklistFor,
  requirementDocumentIdFor,
} from "@core/modules/applications/domain/application-checklist";
import type { ApplicationStatus } from "@core/modules/applications/domain/application-policy";
import {
  applicationAcknowledgmentVersion,
  canTransition,
  consentText,
  coverNoteMaxLength,
  employerAccessRevoked,
  endorsementMaxBytes,
  resumeMaxBytes,
  sharingAcknowledgmentText,
} from "@core/modules/applications/domain/application-policy";
import {
  companyEvidenceRestrictedFor,
  isPostingTakedownActive,
  libraryDocumentProblemFor,
  postingOpenProblemFor,
  sendOfferProblemFor,
} from "@core/modules/applications/domain/application-rules";
import type { Actor } from "@core/shared/actor";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { DateTime, Effect, Result } from "effect";

import {
  applicationOutcomeOf,
  applicationSelect,
  applicationStatusesToDatabase,
  applicationStatusToDomain,
  snapshotDocumentIds,
  termsSnapshotFor,
  termsSnapshotOf,
  toApplicationDocumentResponse,
  toOffer,
  toRow,
} from "./application-row-mappers";
import type { ApplicationRecord } from "./application-row-mappers";
import {
  applicationDocumentFileRowSchema,
  applicationRecordSchema,
  auditNewValuesRowSchema,
  offerRecordSchema,
  studentPostingRecordSchema,
} from "./application-row-schemas";
import { metadataOf, stringField } from "./application-values";
import {
  attemptContextFor,
  employerDetailFor,
} from "./employer-application-reads";
import {
  cancelFutureInterviewsWithClient,
  cancelInterviewRoundWithClient,
  changeInterviewRoundWithClient,
  confirmStudentInterviewRoundWithClient,
  decideInterviewRescheduleWithClient,
  recordInterviewAttendanceWithClient,
  requestInterviewRescheduleWithClient,
  respondInterviewAlternativeWithClient,
  scheduleInterviewRoundWithClient,
} from "./interview-rounds";
import type { CancelledInterviewNotice } from "./interview-rounds";
import { prismaOfferExpiryRepository } from "./prisma-offer-expiry";
import {
  discardStudentApplicationDraftFor,
  endorsementRequiredFor,
  listStudentApplicationDraftsFor,
  saveStudentApplicationDraftFor,
} from "./student-application-drafts";
import {
  loadOfferComparison,
  loadStudentApplicationDetail,
  loadStudentApplicationDocument,
  loadStudentApplicationList,
  loadStudentApplicationPreview,
  loadStudentApplyContext,
  loadStudentDocuments,
  loadStudentOfferDetail,
  loadStudentOffers,
} from "./student-application-reads";
import {
  acceptStudentOffer,
  declineStudentOffer,
} from "./student-offer-actions";
import {
  activeEnrollmentFor as loadActiveEnrollmentFor,
  asApplicationError,
  firstEligibilityConflictFor,
  ongoingPlacementFor,
  studentPostingSelect,
} from "./student-shared";
import type { StudentPostingRecord, TransactionClient } from "./student-shared";

type ApplicationsCapabilityAdapterContract = ApplicationSubmissionPortContract &
  ApplicationReviewPortContract &
  OfferManagementPortContract &
  PostingTakedownPortContract &
  StudentApplicationPortContract &
  StudentDocumentPortContract &
  StudentOfferPortContract;

const runWithClient = async <A>(
  client: TransactionClient,
  run: (tx: TransactionClient) => Promise<A>
) => await run(client);

const decode = <A>(
  reason: ApplicationDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asApplicationError(cause, reason));

const dbResultCall = <A>(
  reason: ApplicationDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asApplicationError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const ongoingPlacementStatuses: DbPlacementStatus[] = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
];

const ongoingApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

const withdrawableApplicationStatuses: DbApplicationStatus[] = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
  "offer_declined",
  "expired",
];

const trimmedOrNull = (value: string | null | undefined) => {
  const trimmed = value?.trim() ?? "";

  return trimmed.length === 0 ? null : trimmed;
};

const slugOrIdWhere = (value: string) => {
  if (isNumericId(value)) {
    return { OR: [{ slug: value }, { id: BigInt(value) }] };
  }

  return { slug: value };
};

const readApplication = async (client: TransactionClient, ref: string) => {
  const record = await client.application.findFirst({
    select: applicationSelect,
    where: slugOrIdWhere(ref),
  });

  if (record === null) {
    throw applicationNotFoundError("application");
  }

  return decodeRowResult(applicationRecordSchema, record);
};

const requireStudentProfile = async (
  client: TransactionClient,
  userId: string
) => {
  const studentId = toBigIntId(userId);

  if (studentId === null) {
    throw applicationValidationError("student_record_missing");
  }

  const profile = await client.studentProfile.findUnique({
    select: { id: true },
    where: { userId: studentId },
  });

  if (profile === null) {
    throw applicationValidationError("student_record_missing");
  }

  return studentId;
};

const resolveCompany = async (client: TransactionClient, actor: Actor) => {
  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    throw applicationNotFoundError("application");
  }

  const company = await client.company.findFirst({
    select: { employerUserId: true, id: true, slug: true },
    where: slugOrIdWhere(actor.scopeId),
  });

  if (company === null) {
    throw applicationNotFoundError("application");
  }

  return company;
};

const membershipActive = async (
  client: TransactionClient,
  company: { employerUserId: bigint | null; id: bigint },
  userId: string
) => {
  const actorId = toBigIntId(userId);

  if (actorId === null) {
    return false;
  }

  if (company.employerUserId === actorId) {
    return true;
  }

  const claim = await client.employerClaim.findFirst({
    select: { id: true },
    where: { claimantId: actorId, companyId: company.id, status: "approved" },
  });

  if (claim !== null) {
    return true;
  }

  const representative = await client.companyRepresentative.findFirst({
    select: { id: true },
    where: { companyId: company.id, status: "active", userId: actorId },
  });

  return representative !== null;
};

const resolvePosting = async (client: TransactionClient, ref: string) => {
  const posting = await client.posting.findFirst({
    select: studentPostingSelect,
    where: slugOrIdWhere(ref),
  });

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  return decodeRowResult(studentPostingRecordSchema, posting);
};

type PostingRecord = StudentPostingRecord;

const liveOfferCount = async (
  client: TransactionClient,
  postingId: bigint,
  now: Date
) =>
  await client.offer.count({
    where: {
      application: { postingId },
      expiresAt: { gt: now },
      status: "pending",
    },
  });

const ongoingPlacementCount = async (
  client: TransactionClient,
  postingId: bigint
) =>
  await client.placement.count({
    where: { postingId, status: { in: ongoingPlacementStatuses } },
  });

const slotsFreeFor = async (
  client: TransactionClient,
  posting: PostingRecord,
  now: Date
) => {
  const placements = await ongoingPlacementCount(client, posting.id);
  const live = await liveOfferCount(client, posting.id, now);

  return posting.availableSlots - placements - live;
};

const selectedBranchFor = (
  posting: PostingRecord,
  branchId: string | null | undefined
) => {
  if (!posting.branchBased) {
    return null;
  }

  const id = branchId?.trim() ?? "";

  if (id.length === 0) {
    throw applicationValidationError("branch_required");
  }

  const branch = posting.branches.find((item) => String(item.id) === id);

  if (branch === undefined) {
    throw applicationConflictError("posting_not_open");
  }

  return branch;
};

const requirePostingOpen = (
  posting: PostingRecord,
  input: Parameters<ApplicationSubmissionPortContract["apply"]>[0],
  branch: PostingRecord["branches"][number] | null
) => {
  const firstProblem = postingOpenProblemFor(
    branch === null
      ? { now: input.now, posting }
      : { branchId: String(branch.id), now: input.now, posting }
  );

  if (firstProblem !== null) {
    throw applicationConflictError(firstProblem);
  }

  return branch;
};

const fileUploadTypeFor = async (
  client: TransactionClient,
  file: { id: bigint; slug: string }
) => {
  const auditInput = await client.auditLog.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { newValues: true },
    where: {
      action: "document.upload",
      entityType: "file",
      OR: [{ entityId: file.id }, { entitySlug: file.slug }],
    },
  });

  if (auditInput === null) {
    return Result.succeed(null);
  }

  return Result.map(
    decodeRowResult(auditNewValuesRowSchema, auditInput),
    (audit) => stringField(metadataOf(audit.newValues), "type")
  );
};

const documentValidationReason = (
  type: "resume" | "endorsement_letter" | "other"
) => {
  if (type === "resume") {
    return "resume_document_missing";
  }

  if (type === "endorsement_letter") {
    return "endorsement_document_missing";
  }

  return "requirement_document_missing";
};

const requireLibraryDocument = async (
  client: TransactionClient,
  input: {
    ref: string;
    studentId: bigint;
    type: "resume" | "endorsement_letter" | "other";
  }
) => {
  const file = await client.file.findFirst({
    select: {
      createdAt: true,
      id: true,
      originalFilename: true,
      scanStatus: true,
      slug: true,
      uploadedById: true,
    },
    where: slugOrIdWhere(input.ref),
  });

  if (file === null) {
    const problem = libraryDocumentProblemFor({ file: null, type: input.type });

    if (problem?.kind === "validation") {
      throw applicationValidationError(problem.reason);
    }

    throw applicationValidationError(documentValidationReason(input.type));
  }

  let profileResume = false;

  if (input.type === "resume") {
    const profile = await client.studentProfile.findUnique({
      select: { resumeFileId: true },
      where: { userId: input.studentId },
    });

    profileResume = profile?.resumeFileId === file.id;
  }

  const decodedUploadType = await fileUploadTypeFor(client, file);

  if (Result.isFailure(decodedUploadType)) {
    return Result.fail(decodedUploadType.failure);
  }

  const uploadType = decodedUploadType.success;

  const problem = libraryDocumentProblemFor({
    file: {
      infected: file.scanStatus === "infected",
      owned: file.uploadedById === input.studentId,
      profileResume,
      uploadType,
    },
    type: input.type,
  });

  if (problem !== null) {
    if (problem.kind === "conflict") {
      throw applicationConflictError(problem.reason);
    }

    throw applicationValidationError(problem.reason);
  }

  return Result.succeed(file);
};

const requireApplicationEligibility = async (
  client: TransactionClient,
  input: {
    studentId: bigint;
  },
  posting: PostingRecord
) => {
  const decodedEnrollment = await loadActiveEnrollmentFor(
    client,
    input.studentId
  );

  if (Result.isFailure(decodedEnrollment)) {
    return Result.fail(decodedEnrollment.failure);
  }

  const decodedPlacement = await ongoingPlacementFor(client, input.studentId);

  if (Result.isFailure(decodedPlacement)) {
    return Result.fail(decodedPlacement.failure);
  }

  const enrollment = decodedEnrollment.success;
  const placement = decodedPlacement.success;

  const firstProblem = firstEligibilityConflictFor({
    enrollment,
    hasPlacement: placement !== null,
    posting,
  });

  if (firstProblem !== null) {
    throw firstProblem;
  }

  if (enrollment === null) {
    throw applicationConflictError("enrollment_required");
  }

  const existing = await client.application.findFirst({
    select: { id: true },
    where: {
      postingId: posting.id,
      status: { in: ongoingApplicationStatuses },
      studentId: input.studentId,
    },
  });

  if (existing !== null) {
    throw applicationConflictError("application_already_open");
  }

  const priorAttempt = await client.application.findFirst({
    orderBy: { appliedAt: "desc" },
    select: { slug: true, status: true },
    where: {
      postingId: posting.id,
      status: { in: ["rejected", "withdrawn"] },
      studentId: input.studentId,
    },
  });

  if (!posting.allowReapply && priorAttempt !== null) {
    throw applicationConflictError("reapply_not_allowed");
  }

  const priorAttemptCount = await client.application.count({
    where: { postingId: posting.id, studentId: input.studentId },
  });

  return Result.succeed({
    enrollment,
    priorAttempt,
    priorAttemptCount,
  });
};

const offerSelect = {
  application: {
    select: {
      id: true,
      posting: { select: { companyId: true, id: true, slug: true } },
      slug: true,
      status: true,
      studentId: true,
    },
  },
  applicationId: true,
  createdAt: true,
  expiresAt: true,
  id: true,
  slug: true,
  status: true,
} as const;

const readOffer = async (client: TransactionClient, ref: string) => {
  const offer = await client.offer.findFirst({
    select: offerSelect,
    where: slugOrIdWhere(ref),
  });

  if (offer === null) {
    throw applicationNotFoundError("offer");
  }

  return decodeRowResult(offerRecordSchema, offer);
};

const visibleApplicationFor = async (
  client: TransactionClient,
  actor: Actor,
  record: ApplicationRecord
) => {
  if (actor.role === "student") {
    const studentId = toBigIntId(actor.userId);

    return record.studentId === studentId
      ? await employerDetailFor(client, record)
      : Result.succeed(null);
  }

  if (actor.role === "company_representative") {
    if (
      actor.scopeType !== "company" ||
      actor.scopeId === null ||
      actor.scopeId.length === 0
    ) {
      return Result.succeed(null);
    }

    const company = await client.company.findFirst({
      select: { employerUserId: true, id: true, slug: true },
      where: slugOrIdWhere(actor.scopeId),
    });

    if (
      company === null ||
      record.posting.companyId !== company.id ||
      !(await membershipActive(client, company, actor.userId))
    ) {
      return Result.succeed(null);
    }

    if (record.readAt === null) {
      const readAt = new Date();

      const updated = await client.application.update({
        data: { readAt },
        select: { id: true },
        where: { id: record.id },
      });

      if (updated.id === record.id) {
        return await employerDetailFor(client, { ...record, readAt });
      }
    }

    return await employerDetailFor(client, record);
  }

  return await employerDetailFor(client, record);
};

const listScopeWhereFor = async (client: TransactionClient, actor: Actor) => {
  if (actor.role === "student") {
    const studentId = toBigIntId(actor.userId);

    return studentId === null
      ? null
      : ({ studentId } satisfies Prisma.ApplicationWhereInput);
  }

  if (actor.role !== "company_representative") {
    return {} satisfies Prisma.ApplicationWhereInput;
  }

  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    return null;
  }

  const company = await client.company.findFirst({
    select: { employerUserId: true, id: true, slug: true },
    where: slugOrIdWhere(actor.scopeId),
  });

  if (
    company === null ||
    !(await membershipActive(client, company, actor.userId))
  ) {
    return null;
  }

  return {
    posting: { companyId: company.id },
  } satisfies Prisma.ApplicationWhereInput;
};

const listFilterWhereFor = (query: ApplicationsQuery) => {
  const filters: Prisma.ApplicationWhereInput[] = [];
  const search = query.search.trim();

  if (search.length > 0) {
    filters.push({
      OR: [
        {
          posting: {
            positionTitle: { contains: search, mode: "insensitive" },
          },
        },
        {
          posting: {
            company: {
              registeredName: { contains: search, mode: "insensitive" },
            },
          },
        },
      ],
    });
  }

  if (query.status !== undefined) {
    filters.push({
      status: { in: applicationStatusesToDatabase(query.status) },
    });
  }

  if (query.outcome !== undefined) {
    filters.push({ status: query.outcome });
  }

  if (query.postingId !== undefined) {
    filters.push({ posting: slugOrIdWhere(query.postingId) });
  }

  if (query.branchId !== undefined) {
    filters.push({ branchId: toBigIntId(query.branchId) ?? -1n });
  }

  if (query.read === "read") {
    filters.push({ readAt: { not: null } });
  }

  if (query.read === "unread") {
    filters.push({ readAt: null });
  }

  return (
    filters.length === 0 ? {} : { AND: filters }
  ) satisfies Prisma.ApplicationWhereInput;
};

const listWhereFor = async (
  client: TransactionClient,
  query: ApplicationsQuery
) => {
  const scope = await listScopeWhereFor(client, query.actor);

  if (scope === null) {
    return null;
  }

  const filter = listFilterWhereFor(query);

  if (Object.keys(scope).length === 0) {
    return filter;
  }

  if (Object.keys(filter).length === 0) {
    return scope;
  }

  return { AND: [scope, filter] } satisfies Prisma.ApplicationWhereInput;
};

const rowWithAttemptFor = async (
  client: TransactionClient,
  record: ApplicationRecord
) => {
  const attemptContext = await attemptContextFor(client, record);

  if (Result.isFailure(attemptContext)) {
    return Result.fail(attemptContext.failure);
  }

  return toRow(record, {
    attemptNumber: attemptContext.success.attemptNumber,
  });
};

const reviewUpdateFor = (input: {
  actorId: string;
  note: string | null;
  now?: Date;
  status: ApplicationStatus;
}) => {
  if (input.status === "interview") {
    return null;
  }

  const dbStatus =
    applicationStatusesToDatabase(input.status)[0] ?? "shortlisted";

  const data: Prisma.ApplicationUncheckedUpdateInput = {
    rejectionReason: input.status === "rejected" ? input.note : null,
    recordVersion: { increment: 1 },
    status: dbStatus,
  };

  if (input.status === "rejected") {
    data.decidedAt = input.now ?? new Date();
    data.decidedById = toBigIntId(input.actorId);
  }

  return data;
};

const requireSendable = async (
  client: TransactionClient,
  current: ApplicationRecord,
  companyId: bigint
) => {
  if (current.posting.companyId !== companyId) {
    throw applicationNotFoundError("application");
  }

  const open = await client.offer.findFirst({
    select: { id: true },
    where: { applicationId: current.id, status: "pending" },
  });

  const problem = sendOfferProblemFor({
    applicationStatus: applicationStatusToDomain(current.status),
    hasOpenOffer: open !== null,
  });

  if (problem !== null) {
    throw applicationConflictError(problem);
  }
};

const withdrawApplicationInTransaction = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    applicationId: string;
    now?: Date | undefined;
    reason: string | null;
  }
) => {
  const studentId = await requireStudentProfile(tx, input.actor.userId);

  await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

  const decodedCurrent = await readApplication(tx, input.applicationId);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;

  if (current.studentId !== studentId) {
    throw applicationNotFoundError("application");
  }

  if (!canTransition(applicationStatusToDomain(current.status), "withdrawn")) {
    throw applicationConflictError("application_not_withdrawable");
  }

  const now = input.now ?? new Date();

  const releasedOffers = await tx.offer.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, slug: true },
    where: { applicationId: current.id, status: "pending" },
  });

  const released = await tx.offer.updateMany({
    data: { respondedAt: now, status: "withdrawn" },
    where: { applicationId: current.id, status: "pending" },
  });

  const withdrawn = await tx.application.updateMany({
    data: {
      recordVersion: { increment: 1 },
      status: "withdrawn",
      withdrawalReason: input.reason,
      withdrawnAt: now,
    },
    where: {
      id: current.id,
      status: { in: withdrawableApplicationStatuses },
    },
  });

  if (withdrawn.count !== 1) {
    throw applicationConflictError("application_not_withdrawable");
  }

  const cancelled = await cancelFutureInterviewsWithClient(tx, {
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    applicationIds: [current.id],
    kind: "withdrawal",
    now,
    reason: input.reason ?? "Application withdrawn.",
  });

  const auditEvents: ApplicationAuditEvent[] = [
    ...cancelled.auditEvents,
    {
      action: "application.withdraw",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: { releasedOffers: released.count },
      outcome: "done",
      reason: input.reason,
      targetId: current.slug,
      targetType: "application",
    },
  ];

  for (const offer of releasedOffers) {
    auditEvents.push({
      action: "offer.withdraw",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: { applicationId: current.slug },
      outcome: "done",
      reason: input.reason ?? "Application withdrawn",
      targetId: offer.slug,
      targetType: "offer",
    });
  }

  const decodedRefreshed = await readApplication(tx, current.slug);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  const attemptContext = await attemptContextFor(tx, current);

  if (Result.isFailure(attemptContext)) {
    return Result.fail(attemptContext.failure);
  }

  return Result.map(
    toRow(decodedRefreshed.success, {
      attemptNumber: attemptContext.success.attemptNumber,
    }),
    (application) => ({
      application,
      auditEvents,
      interviewNotices: cancelled.cancellations,
    })
  );
};

const recordStudentDocumentUploadFor = async (
  db: TransactionClient,
  input: {
    actor: Actor;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
    type: "endorsement_letter" | "other" | "resume";
  }
) => {
  if (input.actor.role !== "student") {
    throw applicationNotFoundError("student_record_scope");
  }

  const maxBytes =
    input.type === "resume" ? resumeMaxBytes : endorsementMaxBytes;

  if (input.sizeBytes > maxBytes) {
    throw applicationValidationError(
      input.type === "resume" ? "resume_too_large" : "endorsement_too_large"
    );
  }

  const actorId = toBigIntId(input.actor.userId);

  if (actorId === null) {
    throw applicationNotFoundError("student_record_scope");
  }

  const profile = await db.studentProfile.findUnique({
    select: { id: true },
    where: { userId: actorId },
  });

  if (profile === null) {
    throw applicationNotFoundError("student_profile");
  }

  return await runWithClient(db, async (tx) => {
    const created = await tx.file.create({
      data: {
        mimeType: input.mimeType,
        originalFilename: input.fileName,
        scanStatus: "pending",
        sizeBytes: BigInt(input.sizeBytes),
        slug: randomUUID(),
        storageKey: input.storageKey,
        uploadedById: actorId,
      },
      select: { slug: true },
    });

    return {
      auditEvents: [
        {
          action: "document.upload",
          actorId: String(actorId),
          actorRole: "student",
          metadata: { sizeBytes: input.sizeBytes, type: input.type },
          outcome: "done",
          targetId: created.slug,
          targetType: "file",
        },
      ] satisfies ApplicationAuditEvent[],
      documentId: created.slug,
      scanStatus: "pending",
    } satisfies RecordedDocumentUpload;
  });
};

interface DocumentMetaSource {
  createdAt: Date;
  originalFilename: string;
  slug: string;
}

const documentMeta = (file: DocumentMetaSource) => ({
  fileName: file.originalFilename,
  slug: file.slug,
  uploadedAt: file.createdAt.toISOString(),
});

interface ResolvedSubmissionDocument {
  file: {
    createdAt: Date;
    id: bigint;
    originalFilename: string;
    slug: string;
  };
  key: string;
  kind: "additional_document" | "endorsement_letter" | "resume";
  label: string;
  requirementKey: string | null;
}

const lockPostingForSubmission = async (
  tx: TransactionClient,
  input: Parameters<ApplicationSubmissionPortContract["apply"]>[0]
) => {
  const postingRef = await tx.posting.findFirst({
    select: { companyId: true, id: true },
    where: slugOrIdWhere(input.postingId),
  });

  if (postingRef !== null) {
    await tx.$queryRaw`SELECT id FROM companies WHERE id = ${postingRef.companyId} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM postings WHERE id = ${postingRef.id} FOR SHARE`;
  }

  const decodedPosting = await resolvePosting(tx, input.postingId);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;
  const branch = selectedBranchFor(posting, input.branchId);

  if (branch !== null) {
    await tx.$queryRaw`SELECT id FROM posting_branches WHERE id = ${branch.id} FOR SHARE`;
  }

  requirePostingOpen(posting, input, branch);

  return Result.succeed({ branch, posting });
};

const resolveSubmissionDocuments = async (input: {
  checklist: readonly StudentApplicationRequirement[];
  submission: Parameters<ApplicationSubmissionPortContract["apply"]>[0];
  studentId: bigint;
  tx: TransactionClient;
}) => {
  const results = await Promise.all(
    input.checklist.map(async (requirement) => {
      const documentRef = requirementDocumentIdFor(requirement, {
        endorsementDocumentId: input.submission.endorsementDocumentId,
        requirementFiles: input.submission.requirementFiles,
        resumeDocumentId: input.submission.resumeDocumentId,
      });

      const documentType =
        requirement.kind === "additional_document" ? "other" : requirement.kind;

      if (documentRef === null) {
        throw applicationValidationError(
          documentValidationReason(documentType)
        );
      }

      const decodedFile = await requireLibraryDocument(input.tx, {
        ref: documentRef,
        studentId: input.studentId,
        type: documentType,
      });

      if (Result.isFailure(decodedFile)) {
        return Result.fail(decodedFile.failure);
      }

      return Result.succeed({
        file: decodedFile.success,
        key: requirement.key,
        kind: requirement.kind,
        label: requirement.label,
        requirementKey:
          requirement.source === "posting" ? requirement.key : null,
      } satisfies ResolvedSubmissionDocument);
    })
  );

  return Result.all(results);
};

const snapshotEntriesFor = (documents: readonly ResolvedSubmissionDocument[]) =>
  documents.map((document) => ({
    documentId: document.file.slug,
    fileName: document.file.originalFilename,
    key: document.key,
    kind: document.kind,
    label: document.label,
    requirementKey: document.requirementKey,
    uploadedAt: document.file.createdAt.toISOString(),
  }));

const submissionAuditEventsFor = (input: {
  branch: { id: bigint; location: { address: string } } | null;
  createdSlug: string;
  documents: readonly ResolvedSubmissionDocument[];
  priorAttempt: { slug: string; status: string } | null;
  snapshotEntries: ReturnType<typeof snapshotEntriesFor>;
  submission: Parameters<ApplicationSubmissionPortContract["apply"]>[0];
  coverNote: string;
  now: Date;
}) => {
  const resumeDocument = input.documents.find(
    (document) => document.kind === "resume"
  );

  const endorsementDocument = input.documents.find(
    (document) => document.kind === "endorsement_letter"
  );

  const fallbackMeta = {
    fileName: "",
    slug: "",
    uploadedAt: input.now.toISOString(),
  };

  const events: ApplicationAuditEvent[] = [
    {
      action: "application.submit",
      actorId: input.submission.actorId,
      actorRole: "student",
      metadata: {
        acknowledgedAt: input.now.toISOString(),
        acknowledgmentText: sharingAcknowledgmentText,
        acknowledgmentVersion: applicationAcknowledgmentVersion,
        branchAddress: input.branch?.location.address ?? null,
        branchId: input.branch === null ? null : String(input.branch.id),
        consentAt: input.now.toISOString(),
        consentText,
        coverNote: input.coverNote.length === 0 ? null : input.coverNote,
        documents: {
          endorsement: endorsementDocument
            ? documentMeta(endorsementDocument.file)
            : null,
          entries: [...input.snapshotEntries],
          resume: resumeDocument
            ? documentMeta(resumeDocument.file)
            : fallbackMeta,
        },
        postingId: input.submission.postingId,
        sharingAcknowledged: true,
      },
      outcome: "done",
      targetId: input.createdSlug,
      targetType: "application",
    },
  ];

  if (input.priorAttempt !== null) {
    events.push({
      action: "application.reapply",
      actorId: input.submission.actorId,
      actorRole: "student",
      metadata: {
        previousApplicationId: input.priorAttempt.slug,
        previousStatus: input.priorAttempt.status,
      },
      outcome: "done",
      targetId: input.createdSlug,
      targetType: "application",
    });
  }

  return events;
};

const applyInTransaction = async (
  tx: TransactionClient,
  input: Parameters<ApplicationSubmissionPortContract["apply"]>[0],
  coverNote: string
) => {
  const studentId = await requireStudentProfile(tx, input.actorId);

  await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;

  const lockedPosting = await lockPostingForSubmission(tx, input);

  if (Result.isFailure(lockedPosting)) {
    return Result.fail(lockedPosting.failure);
  }

  const { branch, posting } = lockedPosting.success;

  const decodedEligibility = await requireApplicationEligibility(
    tx,
    { studentId },
    posting
  );

  if (Result.isFailure(decodedEligibility)) {
    return Result.fail(decodedEligibility.failure);
  }

  const { enrollment, priorAttempt, priorAttemptCount } =
    decodedEligibility.success;

  const endorsementRequired = await endorsementRequiredFor(tx);

  const checklist = applicationChecklistFor({
    endorsementRequired,
    postingRequirements: posting.applicationRequirements ?? [],
  });

  const resolvedDocuments = await resolveSubmissionDocuments({
    checklist,
    submission: input,
    studentId,
    tx,
  });

  if (Result.isFailure(resolvedDocuments)) {
    return Result.fail(resolvedDocuments.failure);
  }

  const documents = resolvedDocuments.success;

  const resumeDocument = documents.find(
    (document) => document.kind === "resume"
  );

  const endorsementDocument = documents.find(
    (document) => document.kind === "endorsement_letter"
  );

  const { now } = input;
  const snapshotEntries = snapshotEntriesFor(documents);
  const termsSnapshot = termsSnapshotFor(posting, branch);

  const createdRow = await tx.application.create({
    data: {
      acknowledgedAt: now,
      acknowledgmentText: sharingAcknowledgmentText,
      acknowledgmentVersion: applicationAcknowledgmentVersion,
      branchId: branch?.id ?? null,
      coverNote: coverNote.length === 0 ? null : coverNote,
      documentsSnapshot: { entries: snapshotEntries },
      endorsementFileId: endorsementDocument?.file.id ?? null,
      enrollmentId: enrollment.id,
      postingId: posting.id,
      resumeFileId: resumeDocument?.file.id ?? null,
      slug: randomUUID(),
      status: "submitted",
      studentId,
      termsSnapshot,
    },
    select: { slug: true },
  });

  await tx.applicationDraft.deleteMany({
    where: { postingId: posting.id, studentId },
  });

  const decodedCreated = await readApplication(tx, createdRow.slug);

  if (Result.isFailure(decodedCreated)) {
    return Result.fail(decodedCreated.failure);
  }

  const created = decodedCreated.success;

  const auditEvents = submissionAuditEventsFor({
    branch,
    coverNote,
    createdSlug: created.slug,
    documents,
    now,
    priorAttempt,
    snapshotEntries,
    submission: { ...input, postingId: posting.slug },
  });

  return Result.map(
    toRow(created, { attemptNumber: priorAttemptCount + 1 }),
    (application) => ({
      application,
      auditEvents,
    })
  );
};

const reviewableApplicationFor = async (
  tx: TransactionClient,
  input: Parameters<ApplicationReviewPortContract["reviewApplication"]>[0]
) => {
  const company = await resolveCompany(tx, input.actor);
  const decodedCurrent = await readApplication(tx, input.applicationId);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;

  if (current.posting.companyId !== company.id) {
    throw applicationNotFoundError("application");
  }

  if (isPostingTakedownActive(current.posting.takedownStatus)) {
    throw applicationConflictError("posting_taken_down");
  }

  if (current.posting.company.vacantAt !== null) {
    throw applicationConflictError("company_vacant");
  }

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("application");
  }

  const domainStatus = applicationStatusToDomain(current.status);

  if (!canTransition(domainStatus, input.status)) {
    throw applicationConflictError("application_review_transition_invalid");
  }

  return Result.succeed({ current, domainStatus });
};

const releasePendingOffersFor = async (
  tx: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    applicationId: bigint;
    applicationSlug: string;
    now: Date;
    reason: string | null;
  }
) => {
  const offers = await tx.offer.findMany({
    orderBy: { createdAt: "asc" },
    select: { slug: true },
    where: { applicationId: input.applicationId, status: "pending" },
  });

  if (offers.length === 0) {
    return [] satisfies ApplicationAuditEvent[];
  }

  await tx.offer.updateMany({
    data: { respondedAt: input.now, status: "withdrawn" },
    where: { applicationId: input.applicationId, status: "pending" },
  });

  return offers.map(
    (offer) =>
      ({
        action: "offer.withdraw",
        actorId: input.actorId,
        actorRole: input.actorRole,
        metadata: { applicationId: input.applicationSlug },
        outcome: "done",
        reason: input.reason,
        targetId: offer.slug,
        targetType: "offer",
      }) satisfies ApplicationAuditEvent
  );
};

const reviewNoticeFor = (
  input: Parameters<ApplicationReviewPortContract["reviewApplication"]>[0],
  current: ApplicationRecord
) => {
  if (
    input.status !== "under_review" &&
    input.status !== "shortlisted" &&
    input.status !== "rejected"
  ) {
    return null;
  }

  const terms = termsSnapshotOf(current.termsSnapshot);

  return {
    companyName: terms?.companyName ?? current.posting.company.registeredName,
    recipient: {
      email: current.student.email,
      userId: String(current.student.id),
    },
    role: terms?.title ?? current.posting.positionTitle,
  };
};

const emptyInterviewCancellations = () => {
  const auditEvents: ApplicationAuditEvent[] = [];
  const cancellations: CancelledInterviewNotice[] = [];

  return { auditEvents, cancellations };
};

const reviewApplicationInTransaction = async (
  tx: TransactionClient,
  input: Parameters<ApplicationReviewPortContract["reviewApplication"]>[0]
) => {
  const reviewable = await reviewableApplicationFor(tx, input);

  if (Result.isFailure(reviewable)) {
    return Result.fail(reviewable.failure);
  }

  const { current, domainStatus } = reviewable.success;
  const now = input.now ?? new Date();

  const update = reviewUpdateFor({
    actorId: input.actor.userId,
    note: input.note,
    now,
    status: input.status,
  });

  if (update !== null) {
    const updated = await tx.application.updateMany({
      data: update,
      where: {
        id: current.id,
        recordVersion: current.recordVersion,
        status: current.status,
      },
    });

    if (updated.count !== 1) {
      throw applicationConflictError("application_review_transition_invalid");
    }
  }

  const reviewAudit = {
    action: "application.review",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: { from: domainStatus, to: input.status },
    outcome: "done",
    reason: input.note,
    targetId: current.slug,
    targetType: "application",
  } satisfies ApplicationAuditEvent;

  const offerAudits =
    input.status === "rejected"
      ? await releasePendingOffersFor(tx, {
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          applicationId: current.id,
          applicationSlug: current.slug,
          now,
          reason: input.note,
        })
      : [];

  const cancelled =
    input.status === "rejected"
      ? await cancelFutureInterviewsWithClient(tx, {
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          applicationIds: [current.id],
          kind: "rejection",
          now,
          reason: input.note ?? "Application rejected.",
        })
      : emptyInterviewCancellations();

  const auditEvents: ApplicationAuditEvent[] = [
    reviewAudit,
    ...offerAudits,
    ...cancelled.auditEvents,
  ];

  const decodedRefreshed = await readApplication(tx, current.slug);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  return Result.map(
    await employerDetailFor(tx, decodedRefreshed.success),
    (application) => ({
      application,
      auditEvents,
      interviewNotices: cancelled.cancellations,
      notice: reviewNoticeFor(input, current),
      status: input.status,
    })
  );
};

const sendOfferInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["sendOffer"]>[0]
) => {
  const decodedCurrent = await readApplication(tx, input.applicationId);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;
  const company = await resolveCompany(tx, input.actor);
  await requireSendable(tx, current, company.id);

  const decodedPosting = await resolvePosting(tx, current.posting.slug);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;
  const offerNow = new Date();

  if (isPostingTakedownActive(posting.takedownStatus)) {
    throw applicationConflictError("posting_taken_down");
  }

  await tx.$queryRaw`SELECT id FROM companies WHERE id = ${posting.company.id} FOR SHARE`;

  const freshCompany = await tx.company.findUnique({
    select: {
      archivedAt: true,
      status: true,
      suspendedAt: true,
      vacantAt: true,
    },
    where: { id: posting.company.id },
  });

  if (freshCompany === null || freshCompany.archivedAt !== null) {
    throw applicationConflictError("company_unverified");
  }

  if (
    freshCompany.status === "suspended" ||
    freshCompany.suspendedAt !== null
  ) {
    throw applicationConflictError("company_suspended");
  }

  if (freshCompany.status !== "verified") {
    throw applicationConflictError("company_unverified");
  }

  if (freshCompany.vacantAt !== null) {
    throw applicationConflictError("company_vacant");
  }

  if (companyEvidenceRestrictedFor(posting.company, offerNow)) {
    throw applicationConflictError("evidence_restricted");
  }

  await tx.$queryRaw`SELECT id FROM postings WHERE id = ${posting.id} FOR UPDATE`;

  if ((await slotsFreeFor(tx, posting, offerNow)) < 1) {
    throw applicationConflictError("posting_no_free_slot");
  }

  const offeredById = toBigIntId(input.actor.userId);

  if (offeredById === null) {
    throw applicationValidationError("employer_account_invalid");
  }

  const offer = await tx.offer.create({
    data: {
      applicationId: current.id,
      expiresAt: input.responseDeadline,
      offeredById,
      slug: randomUUID(),
      status: "pending",
    },
    select: {
      createdAt: true,
      expiresAt: true,
      slug: true,
      status: true,
    },
  });

  await tx.application.update({
    data: { status: "offered" },
    where: { slug: current.slug },
  });

  const decodedRefreshed = await readApplication(tx, current.slug);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  return Result.all({
    application: toRow(decodedRefreshed.success),
    auditEvents: Result.succeed([
      {
        action: "offer.send",
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        metadata: { applicationId: current.slug },
        outcome: "done",
        targetId: offer.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    offer: toOffer({
      applicationSlug: current.slug,
      createdAt: offer.createdAt,
      expiresAt: offer.expiresAt,
      slug: offer.slug,
      status: offer.status,
    }),
  });
};

const withdrawOfferInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["withdrawOffer"]>[0]
) => {
  const decodedOffer = await readOffer(tx, input.offerId);

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;
  const company = await resolveCompany(tx, input.actor);

  if (offer.application.posting.companyId !== company.id) {
    throw applicationNotFoundError("offer");
  }

  if (offer.status !== "pending") {
    throw applicationConflictError("offer_not_open");
  }

  const domainStatus = applicationStatusToDomain(offer.application.status);

  if (!canTransition(domainStatus, "shortlisted")) {
    throw applicationConflictError("application_shortlist_transition_invalid");
  }

  await tx.offer.update({
    data: { respondedAt: new Date(), status: "withdrawn" },
    where: { slug: offer.slug },
  });
  await tx.application.update({
    data: { status: "shortlisted" },
    where: { slug: offer.application.slug },
  });

  const decodedRefreshed = await readApplication(tx, offer.application.slug);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  return Result.all({
    application: toRow(decodedRefreshed.success),
    auditEvents: Result.succeed([
      {
        action: "offer.withdraw",
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        outcome: "done",
        reason: input.reason,
        targetId: offer.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    offer: toOffer({
      applicationSlug: offer.application.slug,
      createdAt: offer.createdAt,
      expiresAt: offer.expiresAt,
      slug: offer.slug,
      status: "withdrawn",
    }),
  });
};

const respondOfferImpl = async (
  db: TransactionClient,
  input: Parameters<OfferManagementPortContract["respondOffer"]>[0],
  now: Date
) => {
  if (input.response === "accept" && input.acknowledged !== true) {
    throw applicationValidationError(
      "offer_acceptance_acknowledgment_required"
    );
  }

  const outcomeResult =
    input.response === "decline"
      ? await declineStudentOffer(db, {
          actor: input.actor,
          now,
          offerId: input.offerId,
          reason: trimmedOrNull(input.reason),
        })
      : await acceptStudentOffer(db, {
          actor: input.actor,
          now,
          offerId: input.offerId,
        });

  if (Result.isFailure(outcomeResult)) {
    return Result.fail(outcomeResult.failure);
  }

  const outcome = outcomeResult.success;

  const decodedApplication = await readApplication(db, outcome.applicationSlug);

  if (Result.isFailure(decodedApplication)) {
    return Result.fail(decodedApplication.failure);
  }

  return Result.all({
    application: toRow(decodedApplication.success),
    auditEvents: Result.succeed(outcome.auditEvents),
    confirmation: Result.succeed(outcome.confirmation),
    interviewNotices: Result.succeed(outcome.interviewNotices ?? []),
    offer: toOffer({
      applicationSlug: outcome.applicationSlug,
      ...outcome.offer,
    }),
  });
};

const postingCompanyRecipients = async (
  db: TransactionClient,
  company: {
    companyRepresentatives: readonly { userId: bigint | null }[];
    employerUserId: bigint | null;
  }
) => {
  const representativeIds = new Set<bigint>();

  if (company.employerUserId !== null) {
    representativeIds.add(company.employerUserId);
  }

  for (const representative of company.companyRepresentatives) {
    if (representative.userId !== null) {
      representativeIds.add(representative.userId);
    }
  }

  if (representativeIds.size === 0) {
    return [];
  }

  const users = await db.user.findMany({
    orderBy: { id: "asc" },
    select: { email: true, id: true },
    where: { id: { in: [...representativeIds] } },
  });

  return users.map((user) => ({
    email: user.email,
    userId: String(user.id),
  }));
};

const postingStudentRecipients = (
  applications: readonly {
    student: { email: string; id: bigint };
  }[]
) => {
  const recipients = new Map<string, { email: string; userId: string }>();

  for (const application of applications) {
    recipients.set(String(application.student.id), {
      email: application.student.email,
      userId: String(application.student.id),
    });
  }

  return [...recipients.values()];
};

const applyPostingTakedownImpl = async (
  db: TransactionClient,
  input: {
    actorId: string;
    actorRole: string;
    now: Date;
    postingId: string;
  }
) => {
  const posting = await db.posting.findFirst({
    select: {
      company: {
        select: {
          companyRepresentatives: {
            select: { userId: true },
            where: { status: "active", userId: { not: null } },
          },
          employerUserId: true,
          registeredName: true,
        },
      },
      id: true,
      positionTitle: true,
      slug: true,
    },
    where: { archivedAt: null, ...slugOrIdWhere(input.postingId) },
  });

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  const representativeRecipients = await postingCompanyRecipients(
    db,
    posting.company
  );

  const applications = await db.application.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      student: { select: { email: true, id: true } },
    },
    where: { postingId: posting.id },
  });

  const studentRecipients = postingStudentRecipients(applications);

  const cancelled = await cancelFutureInterviewsWithClient(db, {
    actorId: input.actorId,
    actorRole: input.actorRole,
    kind: "takedown",
    now: input.now,
    postingId: posting.id,
    reason: "The posting is no longer available.",
  });

  return {
    auditEvents: cancelled.auditEvents,
    cancelledInterviews: cancelled.cancellations.map((notice) => ({
      applicationId: notice.applicationId,
      applicationSlug: notice.applicationId,
      companyName: notice.companyName,
      representativeRecipients: notice.representatives,
      role: notice.role,
      scheduledAt: notice.scheduledAt,
      student: notice.student,
    })),
    companyName: posting.company.registeredName,
    postingSlug: posting.slug,
    remindersCancelled: cancelled.remindersCancelled,
    representativeRecipients,
    role: posting.positionTitle,
    studentRecipients,
  };
};

const addInterviewInTransaction = async (
  db: TransactionClient,
  input: Parameters<ApplicationReviewPortContract["addInterview"]>[0]
) => {
  const now = input.now ?? new Date();

  const outcome = await scheduleInterviewRoundWithClient(db, {
    actor: input.actor,
    applicationId: input.interview.applicationId,
    durationMinutes: input.interview.durationMinutes,
    instructions: input.interview.instructions ?? input.interview.notes ?? null,
    location: input.interview.location,
    mode: input.interview.mode,
    now,
    phoneContact: input.interview.phoneContact,
    startsAt: input.interview.scheduledAt,
    title: input.interview.title,
    videoLink: input.interview.videoLink,
  });

  if (Result.isFailure(outcome)) {
    return Result.fail(outcome.failure);
  }

  const decodedCurrent = await readApplication(
    db,
    input.interview.applicationId
  );

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const detail = await employerDetailFor(db, decodedCurrent.success);

  if (Result.isFailure(detail)) {
    return Result.fail(detail.failure);
  }

  return Result.succeed({
    application: detail.success,
    auditEvents: outcome.success.auditEvents,
    notice: outcome.success.notice,
  });
};

const skippedResult = (input: {
  applicationId: string;
  currentOutcome: ReturnType<typeof applicationOutcomeOf>;
  currentRecordVersion: number;
  reason: NonNullable<BulkReviewResultItem["reason"]>;
  studentName: string;
}) =>
  ({
    applicationId: input.applicationId,
    currentOutcome: input.currentOutcome,
    currentRecordVersion: input.currentRecordVersion,
    outcome: input.currentOutcome,
    reason: input.reason,
    result: "skipped",
    studentName: input.studentName,
  }) satisfies BulkReviewResultItem;

type BulkInput = Parameters<
  ApplicationReviewPortContract["bulkReviewApplications"]
>[0];

type BulkSkipReason = NonNullable<BulkReviewResultItem["reason"]>;

interface BulkUpdatePlan {
  from: ReturnType<typeof applicationStatusToDomain>;
  item: BulkReviewDecisionInput;
  kind: "update";
  record: ApplicationRecord;
  update: Prisma.ApplicationUncheckedUpdateInput;
}

interface BulkSkipPlan {
  item: BulkReviewDecisionInput;
  kind: "skip";
  reason: BulkSkipReason;
  record: ApplicationRecord;
}

type BulkPlan = BulkSkipPlan | BulkUpdatePlan;

const uniqueBulkItems = (items: readonly BulkReviewDecisionInput[]) => {
  const seen = new Set<string>();

  return items.filter((item) => {
    if (seen.has(item.applicationId)) {
      return false;
    }

    seen.add(item.applicationId);

    return true;
  });
};

const loadBulkRecordsFor = async (
  tx: TransactionClient,
  items: readonly BulkReviewDecisionInput[]
) => {
  const recordInputs = await Promise.all(
    items.map(async (item) => {
      const query = tx.application.findFirst({
        select: applicationSelect,
        where: slugOrIdWhere(item.applicationId),
      });

      return await query;
    })
  );

  const records = recordInputs.filter(
    (record): record is NonNullable<typeof record> => record !== null
  );

  if (records.length !== recordInputs.length) {
    throw applicationNotFoundError("application");
  }

  return Result.all(
    records.map((record) => decodeRowResult(applicationRecordSchema, record))
  );
};

const bulkPlanFor = (
  record: ApplicationRecord,
  item: BulkReviewDecisionInput,
  input: BulkInput,
  postingId: bigint,
  companyId: bigint
) => {
  if (
    record.posting.companyId !== companyId ||
    record.posting.id !== postingId
  ) {
    throw applicationNotFoundError("application");
  }

  const currentOutcome = applicationOutcomeOf(record.status);

  const skip = (reason: BulkSkipReason) =>
    ({
      item,
      kind: "skip",
      reason,
      record,
    }) satisfies BulkSkipPlan;

  if (
    (item.expectedOutcome !== undefined &&
      item.expectedOutcome !== currentOutcome) ||
    (item.expectedRecordVersion !== undefined &&
      item.expectedRecordVersion !== record.recordVersion)
  ) {
    return skip("changed");
  }

  if (currentOutcome === input.status) {
    return skip("status_unchanged");
  }

  const domainStatus = applicationStatusToDomain(record.status);
  const targetStatus: ApplicationStatus = input.status;

  if (!canTransition(domainStatus, targetStatus)) {
    return skip(
      currentOutcome === "withdrawn"
        ? "withdrawn_application"
        : "review_transition_invalid"
    );
  }

  const update = reviewUpdateFor({
    actorId: input.actor.userId,
    note: input.status === "rejected" ? input.reason : null,
    now: input.now,
    status: targetStatus,
  });

  if (update === null) {
    return skip("review_transition_invalid");
  }

  return {
    from: domainStatus,
    item,
    kind: "update",
    record,
    update,
  } satisfies BulkUpdatePlan;
};

const bulkSkipAudit = (
  plan: BulkSkipPlan,
  input: BulkInput,
  batchId: string
) => {
  const event: ApplicationAuditEvent = {
    action: "application.review_skipped",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      batchId,
      currentOutcome: applicationOutcomeOf(plan.record.status),
      currentRecordVersion: plan.record.recordVersion,
      expectedOutcome: plan.item.expectedOutcome ?? null,
      expectedRecordVersion: plan.item.expectedRecordVersion ?? null,
      reason: plan.reason,
      to: input.status,
    },
    outcome: "denied",
    reason: plan.reason,
    targetId: plan.record.slug,
    targetType: "application",
  };

  return event;
};

const bulkReviewAudit = (
  plan: BulkUpdatePlan,
  input: BulkInput,
  batchId: string
) => {
  const event: ApplicationAuditEvent = {
    action: "application.review",
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      batchId,
      expectedOutcome: plan.item.expectedOutcome ?? null,
      expectedRecordVersion: plan.item.expectedRecordVersion ?? null,
      from: plan.from,
      to: input.status,
    },
    outcome: "done",
    reason: input.reason,
    targetId: plan.record.slug,
    targetType: "application",
  };

  return event;
};

const bulkOfferWithdrawAudits = (
  plan: BulkUpdatePlan,
  input: BulkInput,
  batchId: string,
  offers: readonly { applicationId: bigint; id: bigint; slug: string }[]
) =>
  offers.flatMap((offer) => {
    if (offer.applicationId !== plan.record.id) {
      return [];
    }

    const event: ApplicationAuditEvent = {
      action: "offer.withdraw",
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { applicationId: plan.record.slug, batchId },
      outcome: "done",
      reason: input.reason,
      targetId: offer.slug,
      targetType: "offer",
    };

    return [event];
  });

const bulkNoticeFor = (plan: BulkUpdatePlan, input: BulkInput) => {
  const terms = termsSnapshotOf(plan.record.termsSnapshot);

  return {
    applicationId: plan.record.slug,
    companyName:
      terms?.companyName ?? plan.record.posting.company.registeredName,
    outcome: input.status,
    recipient: {
      email: plan.record.student.email,
      userId: String(plan.record.student.id),
    },
    role: terms?.title ?? plan.record.posting.positionTitle,
  } satisfies BulkReviewOutcome["notices"][number];
};

const pendingOffersForBulk = async (
  tx: TransactionClient,
  plans: readonly BulkUpdatePlan[],
  status: BulkInput["status"]
) => {
  if (status !== "rejected" || plans.length === 0) {
    return [] satisfies { applicationId: bigint; id: bigint; slug: string }[];
  }

  return await tx.offer.findMany({
    orderBy: [{ applicationId: "asc" }, { createdAt: "asc" }],
    select: { applicationId: true, id: true, slug: true },
    where: {
      applicationId: { in: plans.map((plan) => plan.record.id) },
      status: "pending",
    },
  });
};

const applyBulkUpdates = async (
  tx: TransactionClient,
  plans: readonly BulkUpdatePlan[]
) =>
  await Promise.all(
    plans.map(async (plan) => {
      const updated = await tx.application.updateMany({
        data: plan.update,
        where: {
          id: plan.record.id,
          recordVersion: plan.record.recordVersion,
          status: plan.record.status,
        },
      });

      return updated.count === 1;
    })
  );

const releaseBulkOffers = async (
  tx: TransactionClient,
  input: BulkInput,
  offers: readonly { id: bigint }[]
) => {
  if (offers.length === 0) {
    return;
  }

  await tx.offer.updateMany({
    data: { respondedAt: input.now, status: "withdrawn" },
    where: { id: { in: offers.map((offer) => offer.id) }, status: "pending" },
  });
};

const bulkOutcomeFor = (
  plan: BulkPlan,
  applied: boolean,
  input: BulkInput,
  batchId: string,
  offers: readonly { applicationId: bigint; id: bigint; slug: string }[]
) => {
  if (plan.kind === "skip") {
    return {
      audits: [bulkSkipAudit(plan, input, batchId)],
      notice: null,
      result: skippedResult({
        applicationId: plan.record.slug,
        currentOutcome: applicationOutcomeOf(plan.record.status),
        currentRecordVersion: plan.record.recordVersion,
        reason: plan.reason,
        studentName: plan.record.student.name,
      }) satisfies BulkReviewResultItem,
    };
  }

  if (!applied) {
    const changed = {
      item: plan.item,
      kind: "skip",
      reason: "changed",
      record: plan.record,
    } satisfies BulkSkipPlan;

    return bulkOutcomeFor(changed, false, input, batchId, offers);
  }

  return {
    audits: [
      bulkReviewAudit(plan, input, batchId),
      ...bulkOfferWithdrawAudits(plan, input, batchId, offers),
    ],
    notice: bulkNoticeFor(plan, input),
    result: {
      applicationId: plan.record.slug,
      currentOutcome: applicationOutcomeOf(plan.record.status),
      currentRecordVersion: plan.record.recordVersion + 1,
      outcome: input.status,
      reason: null,
      result: "updated",
      studentName: plan.record.student.name,
    } satisfies BulkReviewResultItem,
  };
};

const bulkReviewApplicationsInTransaction = async (
  tx: TransactionClient,
  input: BulkInput
) => {
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("application");
  }

  const decodedPosting = await resolvePosting(tx, input.postingId);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;

  if (posting.company.id !== company.id) {
    throw applicationNotFoundError("application");
  }

  const openProblem = postingOpenProblemFor({ now: input.now, posting });

  if (openProblem !== null) {
    throw applicationConflictError(openProblem);
  }

  const items = uniqueBulkItems(input.items);
  const decodedRecords = await loadBulkRecordsFor(tx, items);

  if (Result.isFailure(decodedRecords)) {
    return Result.fail(decodedRecords.failure);
  }

  const plans = decodedRecords.success.map((record, index) =>
    bulkPlanFor(
      record,
      items[index] ?? { applicationId: record.slug },
      input,
      posting.id,
      company.id
    )
  );

  const updatePlans = plans.filter(
    (plan): plan is BulkUpdatePlan => plan.kind === "update"
  );

  const updatedFlags = await applyBulkUpdates(tx, updatePlans);

  const flagsByRecord = new Map(
    updatePlans.map(
      (plan, index) =>
        [String(plan.record.id), updatedFlags[index] === true] as const
    )
  );

  const rejectedOffers = await pendingOffersForBulk(
    tx,
    updatePlans,
    input.status
  );

  const successfulPlans = updatePlans.filter(
    (plan) => flagsByRecord.get(String(plan.record.id)) === true
  );

  const appliedOffers = rejectedOffers.filter((offer) =>
    successfulPlans.some((plan) => plan.record.id === offer.applicationId)
  );

  await releaseBulkOffers(tx, input, appliedOffers);

  const cancelled =
    input.status === "rejected"
      ? await cancelFutureInterviewsWithClient(tx, {
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          applicationIds: successfulPlans.map((plan) => plan.record.id),
          kind: "rejection",
          now: input.now,
          reason: input.reason ?? "Application rejected.",
        })
      : emptyInterviewCancellations();

  const batchId = randomUUID();

  const outcomes = plans.map((plan) =>
    bulkOutcomeFor(
      plan,
      plan.kind === "skip" ||
        flagsByRecord.get(String(plan.record.id)) === true,
      input,
      batchId,
      appliedOffers
    )
  );

  return Result.succeed({
    auditEvents: [
      ...outcomes.flatMap((outcome) => outcome.audits),
      ...cancelled.auditEvents,
    ],
    batchId,
    interviewNotices: cancelled.cancellations,
    notices: outcomes.flatMap((outcome) =>
      outcome.notice === null ? [] : [outcome.notice]
    ),
    results: outcomes.map((outcome) => outcome.result),
    status: input.status,
  } satisfies BulkReviewOutcome);
};

const compareApplicationsInTransaction = async (
  tx: TransactionClient,
  input: Parameters<ApplicationReviewPortContract["compareApplications"]>[0]
) => {
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("application");
  }

  const decodedPosting = await resolvePosting(tx, input.postingId);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;

  if (posting.company.id !== company.id) {
    throw applicationValidationError("application_compare_unavailable");
  }

  const details = await Promise.all(
    input.applicationIds.map(async (applicationId) => {
      const recordInput = await tx.application.findFirst({
        select: applicationSelect,
        where: slugOrIdWhere(applicationId),
      });

      if (recordInput === null) {
        throw applicationValidationError("application_compare_unavailable");
      }

      const decoded = decodeRowResult(applicationRecordSchema, recordInput);

      if (Result.isFailure(decoded)) {
        return Result.fail(decoded.failure);
      }

      const record = decoded.success;

      if (record.posting.companyId !== company.id) {
        throw applicationValidationError("application_compare_unavailable");
      }

      if (record.posting.id !== posting.id) {
        throw applicationConflictError("application_compare_posting_mismatch");
      }

      return await employerDetailFor(tx, record);
    })
  );

  return Result.all(details);
};

const employerApplicationDocumentFor = async (
  tx: TransactionClient,
  input: Parameters<ApplicationReviewPortContract["getApplicationDocument"]>[0]
) => {
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("document");
  }

  const decodedCurrent = await readApplication(tx, input.applicationId);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;

  if (current.posting.companyId !== company.id) {
    throw applicationNotFoundError("document");
  }

  if (employerAccessRevoked(applicationOutcomeOf(current.status))) {
    throw applicationForbiddenError("application_access_revoked");
  }

  const allowed = snapshotDocumentIds(current.documentsSnapshot);

  if (current.resumeFile !== null) {
    allowed.add(current.resumeFile.slug);
  }

  if (current.endorsementFile !== null) {
    allowed.add(current.endorsementFile.slug);
  }

  if (!allowed.has(input.documentId)) {
    throw applicationNotFoundError("document");
  }

  const fileInput = await tx.file.findUnique({
    select: {
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      storageKey: true,
    },
    where: { slug: input.documentId },
  });

  if (fileInput === null) {
    throw applicationNotFoundError("document");
  }

  const decodedFile = decodeRowResult(
    applicationDocumentFileRowSchema,
    fileInput
  );

  if (Result.isFailure(decodedFile)) {
    return Result.fail(decodedFile.failure);
  }

  if (decodedFile.success.scanStatus === "infected") {
    throw applicationConflictError("file_not_ready_for_download");
  }

  return Result.succeed(toApplicationDocumentResponse(decodedFile.success));
};

const employerDetailAfter: (
  db: TransactionClient,
  ref: string
) => Promise<Result.Result<ApplicationDetail, RowDecodeError>> = async (
  db,
  ref
) => {
  const decoded = await readApplication(db, ref);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return await employerDetailFor(db, decoded.success);
};

const createApplicationsRepositoryFor = (db: TransactionClient) =>
  ({
    ...prismaOfferExpiryRepository,

    applyPostingTakedown: (input) =>
      dbResultCall("posting_takedown", async () =>
        Result.succeed(await applyPostingTakedownImpl(db, input))
      ),

    addInterview: (input) =>
      dbResultCall(
        "record_interview",
        async () => await addInterviewInTransaction(db, input)
      ),

    cancelInterview: (input) =>
      dbResultCall("cancel_interview", async () => {
        const outcome = await cancelInterviewRoundWithClient(db, {
          actor: input.actor,
          interviewId: input.interviewId,
          now: input.now ?? new Date(),
          reason: input.reason,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const application = await employerDetailAfter(
          db,
          outcome.success.applicationId
        );

        if (Result.isFailure(application)) {
          return Result.fail(application.failure);
        }

        return Result.succeed({
          application: application.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    changeInterview: (input) =>
      dbResultCall("change_interview", async () => {
        const outcome = await changeInterviewRoundWithClient(db, {
          actor: input.actor,
          durationMinutes: input.durationMinutes,
          instructions: input.instructions,
          interviewId: input.interviewId,
          location: input.location,
          mode: input.mode,
          now: input.now ?? new Date(),
          phoneContact: input.phoneContact,
          reason: input.reason,
          startsAt: input.scheduledAt,
          title: input.title,
          videoLink: input.videoLink,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const application = await employerDetailAfter(
          db,
          outcome.success.applicationId
        );

        if (Result.isFailure(application)) {
          return Result.fail(application.failure);
        }

        return Result.succeed({
          application: application.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    decideInterviewReschedule: (input) =>
      dbResultCall("decide_interview_reschedule", async () => {
        const outcome = await decideInterviewRescheduleWithClient(db, {
          actor: input.actor,
          decision: input.decision,
          decisionReason: input.decisionReason,
          durationMinutes: input.durationMinutes,
          now: input.now ?? new Date(),
          requestId: input.requestId,
          startsAt: input.scheduledAt,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const application = await employerDetailAfter(
          db,
          outcome.success.applicationId
        );

        if (Result.isFailure(application)) {
          return Result.fail(application.failure);
        }

        return Result.succeed({
          application: application.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    recordInterviewAttendance: (input) =>
      dbResultCall("record_interview_attendance", async () => {
        const outcome = await recordInterviewAttendanceWithClient(db, {
          actor: input.actor,
          interviewId: input.interviewId,
          note: input.note,
          now: input.now ?? new Date(),
          outcome: input.outcome,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const application = await employerDetailAfter(
          db,
          outcome.success.applicationId
        );

        if (Result.isFailure(application)) {
          return Result.fail(application.failure);
        }

        return Result.succeed({
          application: application.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    apply: (input) =>
      dbResultCall("submit_application", async () => {
        if (input.sharingAcknowledged !== true) {
          throw applicationValidationError("sharing_acknowledgment_required");
        }

        const coverNote = input.coverNote?.trim() ?? "";

        if (coverNote.length > coverNoteMaxLength) {
          throw applicationValidationError("cover_note_too_long");
        }

        return await applyInTransaction(db, input, coverNote);
      }),

    discardDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asApplicationError(cause, "discard_application_draft"),
        try: async () => {
          await discardStudentApplicationDraftFor(db, input);
        },
      }),

    previewStudentApplication: (input) =>
      dbResultCall(
        "preview_application",
        async () => await loadStudentApplicationPreview(db, input.actor, input)
      ),

    saveDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "save_application_draft"),
        try: async () => await saveStudentApplicationDraftFor(db, input),
      }),

    getApplication: (input) =>
      dbResultCall("read_application", async () => {
        const record = await db.application.findFirst({
          select: applicationSelect,
          where: slugOrIdWhere(input.applicationId),
        });

        if (record === null) {
          return Result.succeed(null);
        }

        const decodedRecord = decodeRowResult(applicationRecordSchema, record);

        if (Result.isFailure(decodedRecord)) {
          return Result.fail(decodedRecord.failure);
        }

        return await visibleApplicationFor(
          db,
          input.actor,
          decodedRecord.success
        );
      }),

    getApplicationDocument: (input) =>
      dbResultCall(
        "read_document",
        async () => await employerApplicationDocumentFor(db, input)
      ),

    listApplications: (query: ApplicationsQuery) =>
      dbResultCall("read_applications", async () => {
        const where = await listWhereFor(db, query);

        if (where === null) {
          return Result.succeed([] satisfies ApplicationRow[]);
        }

        const records = await db.application.findMany({
          orderBy: { appliedAt: "desc" },
          select: applicationSelect,
          where,
        });

        const decoded = Result.all(
          records.map((record) =>
            decodeRowResult(applicationRecordSchema, record)
          )
        );

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const rows = await Promise.all(
          decoded.success.map(
            async (record) => await rowWithAttemptFor(db, record)
          )
        );

        return Result.all(rows);
      }),

    bulkReviewApplications: (input) =>
      dbResultCall(
        "bulk_review",
        async () => await bulkReviewApplicationsInTransaction(db, input)
      ),

    compareApplications: (input) =>
      dbResultCall(
        "compare_applications",
        async () => await compareApplicationsInTransaction(db, input)
      ),

    respondOffer: (input) =>
      Effect.gen(function* respondOfferEffect() {
        const now = yield* DateTime.nowAsDate;

        return yield* dbResultCall(
          "answer_offer",
          async () => await respondOfferImpl(db, input, now)
        );
      }),

    reviewApplication: (input) =>
      dbResultCall(
        "save_review",
        async () => await reviewApplicationInTransaction(db, input)
      ),

    sendOffer: (input) =>
      dbResultCall(
        "send_offer",
        async () => await sendOfferInTransaction(db, input)
      ),

    withdrawApplication: (input) =>
      dbResultCall(
        "withdraw_application",
        async () => await withdrawApplicationInTransaction(db, input)
      ),

    confirmInterview: (input) =>
      dbResultCall("confirm_interview", async () => {
        const outcome = await confirmStudentInterviewRoundWithClient(db, {
          actor: input.actor,
          applicationId: input.applicationId,
          interviewId: input.interviewId,
          now: input.now ?? new Date(),
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const decodedApplication = await loadStudentApplicationDetail(
          db,
          input.actor,
          input.applicationId
        );

        if (Result.isFailure(decodedApplication)) {
          return Result.fail(decodedApplication.failure);
        }

        return Result.succeed({
          application: decodedApplication.success,
          auditEvents: outcome.success.auditEvents,
          notice: null,
        });
      }),

    compareStudentOffers: (input) =>
      dbResultCall(
        "compare_offers",
        async () => await loadOfferComparison(db, input.actor, input.offerIds)
      ),

    getStudentApplicationDetail: (input) =>
      dbResultCall(
        "read_application",
        async () =>
          await loadStudentApplicationDetail(
            db,
            input.actor,
            input.applicationId
          )
      ),

    getStudentApplicationDocument: (input) =>
      dbResultCall(
        "read_document",
        async () => await loadStudentApplicationDocument(db, input.actor, input)
      ),

    getStudentApplyContext: (input) =>
      dbResultCall(
        "load_application_form",
        async () =>
          await loadStudentApplyContext(db, input.actor, input.postingId)
      ),

    getStudentOfferDetail: (input) =>
      dbResultCall(
        "read_offer",
        async () => await loadStudentOfferDetail(db, input.actor, input.offerId)
      ),

    getStudentPublicKey: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_account_key"),
        try: async () => {
          const studentId = toBigIntId(input.actor.userId);

          if (studentId === null) {
            throw applicationNotFoundError("student_account");
          }

          const user = await db.user.findUnique({
            select: { slug: true },
            where: { id: studentId },
          });

          if (user === null) {
            throw applicationNotFoundError("student_account");
          }

          return user.slug;
        },
      }),

    listStudentApplicationDrafts: (input) =>
      dbResultCall(
        "read_application_drafts",
        async () => await listStudentApplicationDraftsFor(db, input.actor)
      ),

    listStudentApplications: (input) =>
      dbResultCall(
        "read_your_applications",
        async () => await loadStudentApplicationList(db, input.actor)
      ),

    listStudentDocuments: (input) =>
      dbResultCall(
        "read_your_documents",
        async () => await loadStudentDocuments(db, input.actor)
      ),

    listStudentOffers: (input) =>
      dbResultCall(
        "read_your_offers",
        async () => await loadStudentOffers(db, input.actor)
      ),

    recordStudentDocumentUpload: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "record_uploaded_file"),
        try: async () => await recordStudentDocumentUploadFor(db, input),
      }),

    requestInterviewReschedule: (input) =>
      dbResultCall("request_interview_time", async () => {
        const outcome = await requestInterviewRescheduleWithClient(db, {
          actor: input.actor,
          applicationId: input.applicationId,
          interviewId: input.interviewId,
          now: input.now ?? new Date(),
          proposedDurationMinutes: input.proposedDurationMinutes,
          proposedStartsAt: input.proposedStartsAt,
          reason: input.reason,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const decodedApplication = await loadStudentApplicationDetail(
          db,
          input.actor,
          input.applicationId
        );

        if (Result.isFailure(decodedApplication)) {
          return Result.fail(decodedApplication.failure);
        }

        return Result.succeed({
          application: decodedApplication.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    respondInterviewAlternative: (input) =>
      dbResultCall("decide_interview_reschedule", async () => {
        const outcome = await respondInterviewAlternativeWithClient(db, {
          actor: input.actor,
          decisionReason: input.decisionReason,
          now: input.now ?? new Date(),
          requestId: input.requestId,
          response: input.response,
        });

        if (Result.isFailure(outcome)) {
          return Result.fail(outcome.failure);
        }

        const decodedApplication = await loadStudentApplicationDetail(
          db,
          input.actor,
          outcome.success.applicationId
        );

        if (Result.isFailure(decodedApplication)) {
          return Result.fail(decodedApplication.failure);
        }

        return Result.succeed({
          application: decodedApplication.success,
          auditEvents: outcome.success.auditEvents,
          notice: outcome.success.notice,
        });
      }),

    withdrawOffer: (input) =>
      dbResultCall(
        "withdraw_offer",
        async () => await withdrawOfferInTransaction(db, input)
      ),
  }) satisfies ApplicationsCapabilityAdapterContract;

const runOnRepository = <A, E>(
  use: (
    repository: ApplicationsCapabilityAdapterContract
  ) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createApplicationsRepositoryFor(db)));

export const createPrismaApplicationsAdapter = () => {
  const repository: ApplicationsCapabilityAdapterContract = {
    expireOffers: (input) =>
      runOnRepository((repo) => repo.expireOffers(input)),
    addInterview: (input) =>
      runOnRepository((repo) => repo.addInterview(input)),
    cancelInterview: (input) =>
      runOnRepository((repo) => repo.cancelInterview(input)),
    changeInterview: (input) =>
      runOnRepository((repo) => repo.changeInterview(input)),
    decideInterviewReschedule: (input) =>
      runOnRepository((repo) => repo.decideInterviewReschedule(input)),
    recordInterviewAttendance: (input) =>
      runOnRepository((repo) => repo.recordInterviewAttendance(input)),
    apply: (input) => runOnRepository((repo) => repo.apply(input)),
    discardDraft: (input) =>
      runOnRepository((repo) => repo.discardDraft(input)),
    saveDraft: (input) => runOnRepository((repo) => repo.saveDraft(input)),
    previewStudentApplication: (input) =>
      runOnRepository((repo) => repo.previewStudentApplication(input)),
    applyPostingTakedown: (input) =>
      runOnRepository((repo) => repo.applyPostingTakedown(input)),
    getApplication: (input) =>
      runOnRepository((repo) => repo.getApplication(input)),
    getApplicationDocument: (input) =>
      runOnRepository((repo) => repo.getApplicationDocument(input)),
    listApplications: (query) =>
      runOnRepository((repo) => repo.listApplications(query)),
    bulkReviewApplications: (input) =>
      runOnRepository((repo) => repo.bulkReviewApplications(input)),
    compareApplications: (input) =>
      runOnRepository((repo) => repo.compareApplications(input)),
    respondOffer: (input) =>
      runOnRepository((repo) => repo.respondOffer(input)),
    reviewApplication: (input) =>
      runOnRepository((repo) => repo.reviewApplication(input)),
    sendOffer: (input) => runOnRepository((repo) => repo.sendOffer(input)),
    withdrawApplication: (input) =>
      runOnRepository((repo) => repo.withdrawApplication(input)),
    withdrawOffer: (input) =>
      runOnRepository((repo) => repo.withdrawOffer(input)),
    listStudentApplications: (input) =>
      runOnRepository((repo) => repo.listStudentApplications(input)),
    listStudentApplicationDrafts: (input) =>
      runOnRepository((repo) => repo.listStudentApplicationDrafts(input)),
    getStudentPublicKey: (input) =>
      runOnRepository((repo) => repo.getStudentPublicKey(input)),
    getStudentApplicationDetail: (input) =>
      runOnRepository((repo) => repo.getStudentApplicationDetail(input)),
    getStudentApplyContext: (input) =>
      runOnRepository((repo) => repo.getStudentApplyContext(input)),
    listStudentDocuments: (input) =>
      runOnRepository((repo) => repo.listStudentDocuments(input)),
    recordStudentDocumentUpload: (input) =>
      runOnRepository((repo) => repo.recordStudentDocumentUpload(input)),
    confirmInterview: (input) =>
      runOnRepository((repo) => repo.confirmInterview(input)),
    requestInterviewReschedule: (input) =>
      runOnRepository((repo) => repo.requestInterviewReschedule(input)),
    respondInterviewAlternative: (input) =>
      runOnRepository((repo) => repo.respondInterviewAlternative(input)),
    listStudentOffers: (input) =>
      runOnRepository((repo) => repo.listStudentOffers(input)),
    getStudentOfferDetail: (input) =>
      runOnRepository((repo) => repo.getStudentOfferDetail(input)),
    compareStudentOffers: (input) =>
      runOnRepository((repo) => repo.compareStudentOffers(input)),
    getStudentApplicationDocument: (input) =>
      runOnRepository((repo) => repo.getStudentApplicationDocument(input)),
  };

  return repository;
};
