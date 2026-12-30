import { randomUUID } from "node:crypto";

import type { ApplicationStatus as DbApplicationStatus } from "@catalyst-v2/db/generated";
import { and, or, type ModelAccessor } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "../../../../../db/prisma/generated8/contract.d.js";
import type {
  ApplicationDatabaseReason,
  ApplicationError,
} from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationForbiddenError,
  applicationNotFoundError,
  applicationValidationError,
  isApplicationError,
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
  ApplicationOfferContext,
  ApplicationDetail,
  ApplicationRow,
  OfferExtensionRequestView,
  OfferBranchOption,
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
import {
  defaultOfferResponseDeadline,
  offerExtensionDeadlineValid,
  offerExpiredAt,
  offerTargetWarningFor,
} from "@core/modules/applications/domain/offer-policy";
import type { Actor } from "@core/shared/actor";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Option, Result, Schema } from "effect";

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
  toOfferHistoryItem,
  toRow,
} from "./application-row-mappers";
import type { ApplicationRecord } from "./application-row-mappers";
import {
  applicationDocumentFileRowSchema,
  applicationRecordSchema,
  auditNewValuesRowSchema,
  offerContextApplicationRowSchema,
  offerExtensionDecisionRowSchema,
  offerGateFactsRowSchema,
  offerRecordSchema,
  offerReminderJobPayloadSchema,
  offerReminderJobRowSchema,
  offerReminderOfferRowSchema,
  studentOfferRecordSchema,
  studentPostingRecordSchema,
} from "./application-row-schemas";
import { metadataOf, stringField } from "./application-values";
import { closeCompetingRecordsFor } from "./competing-records";
import {
  attemptContextFor,
  employerDetailFor,
} from "./employer-application-reads";
import {
  placementRecipients,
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
import type {
  CancelledInterviewNotice,
  InterviewCancellationOutcome,
} from "./interview-rounds";
import {
  cancelOfferReminderJobs,
  scheduleOfferReminders,
} from "./offer-reminder-jobs";
import { issueOfferInTransaction } from "./offer-write-helpers";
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
  confirmedPlacementCountForBranch,
  firstEligibilityConflictFor,
  ongoingPlacementFor,
  slugOrIdWhere,
  studentOfferFragment,
  studentPostingFragment,
  validPendingOfferCountForBranch,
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

const decode: <A>(
  reason: ApplicationDatabaseReason,
  result: Result.Result<A, RowDecodeError | ApplicationError>
) => Effect.Effect<A, ApplicationError> = (reason, result) => {
  if (Result.isSuccess(result)) {
    return Effect.succeed(result.success);
  }

  if (isApplicationError(result.failure)) {
    return Effect.fail(result.failure);
  }

  return liftRowResult(Result.fail(result.failure), (cause) =>
    asApplicationError(cause, reason)
  );
};

const dbResultCall: <A>(
  reason: ApplicationDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError | ApplicationError>>
) => Effect.Effect<A, ApplicationError> = (reason, run) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asApplicationError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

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

const applicationSelectFields = [
  "acknowledgedAt",
  "acknowledgmentText",
  "acknowledgmentVersion",
  "appliedAt",
  "branchId",
  "coverNote",
  "decidedAt",
  "decidedById",
  "documentsSnapshot",
  "endorsementFileId",
  "enrollmentId",
  "id",
  "readAt",
  "recordVersion",
  "rejectionReason",
  "resumeFileId",
  "slug",
  "status",
  "studentId",
  "termsSnapshot",
  "withdrawalReason",
  "withdrawnAt",
] as const;

const applicationFragment = (client: TransactionClient) =>
  client.orm.public.Application.fragment((application) =>
    application
      .select(...applicationSelectFields)
      .include("branch", (branch) =>
        branch
          .select("id")
          .include("location", (location) => location.select("address"))
      )
      .include("endorsementFile", (file) =>
        file.select("createdAt", "id", "originalFilename", "slug")
      )
      .include("enrollment", (enrollment) =>
        enrollment
          .select("programId", "yearLevel")
          .include("program", (program) =>
            program.select(
              "abbreviation",
              "id",
              "name",
              "ojtStartYear",
              "requiredHoursDefault",
              "slug"
            )
          )
          .include("section", (section) => section.select("generatedName"))
      )
      .include("offers", (offer) =>
        offer
          .select(
            "createdAt",
            "declineReason",
            "expiresAt",
            "id",
            "offeredBranchId",
            "previousOfferId",
            "respondedAt",
            "senderNote",
            "slug",
            "status",
            "versionNo",
            "withdrawnReason"
          )
          .orderBy((x) => x.createdAt.desc())
      )
      .include("posting", (posting) =>
        posting
          .select(
            "allowReapply",
            "archivedAt",
            "branchBased",
            "companyId",
            "deadline",
            "id",
            "positionTitle",
            "slug",
            "status",
            "takedownStatus"
          )
          .include("branches", (branch) =>
            branch
              .select(
                "targetReachedAt",
                "keptOpenAt",
                "closedAt",
                "closeReason",
                "id",
                "target"
              )
              .orderBy((x) => x.id.asc())
              .include("location", (location) => location.select("address"))
          )
          .include("company", (company) =>
            company.select("registeredName", "vacantAt")
          )
          .include("postingPrograms", (postingProgram) =>
            postingProgram
              .include("program", (program) =>
                program.select(
                  "abbreviation",
                  "id",
                  "name",
                  "ojtStartYear",
                  "requiredHoursDefault",
                  "slug"
                )
              )
              .orderBy((x) => x.programId.asc())
          )
          .include("postingSkills", (postingSkill) =>
            postingSkill
              .select("skillType")
              .orderBy((x) => x.id.asc())
              .include("skill", (skill) => skill.select("name", "slug"))
          )
      )
      .include("resumeFile", (file) =>
        file.select(
          "createdAt",
          "id",
          "originalFilename",
          "scanStatus",
          "slug"
        )
      )
      .include("student", (student) =>
        student
          .select("email", "id", "name", "phoneNumber")
          .include("studentProfile", (profile) => profile.select("studentId"))
          .include("studentSkills", (studentSkill) =>
            studentSkill.include("skill", (skill) =>
              skill.select("archivedAt", "name", "slug")
            )
          )
      )
  );

const offerFragment = (client: TransactionClient) =>
  client.orm.public.Offer.fragment((offer) =>
    offer
      .select(
        "acceptedBranchId",
        "alternateBranchConsentAt",
        "alternateBranchConsentText",
        "applicationId",
        "appliedBranchId",
        "companyPdfFileId",
        "createdAt",
        "declineReason",
        "expiresAt",
        "id",
        "letterSnapshot",
        "offeredBranchId",
        "previousOfferId",
        "respondedAt",
        "resolvedById",
        "senderNote",
        "slug",
        "status",
        "termsSnapshot",
        "versionNo",
        "withdrawnReason"
      )
      .include("application", (application) =>
        application
          .select("branchId", "id", "slug", "status", "studentId")
          .include("posting", (posting) =>
            posting
              .select("companyId", "id", "positionTitle", "slug")
              .include("company", (company) =>
                company.select("registeredName", "slug")
              )
          )
          .include("student", (student) =>
            student.select("email", "id", "name")
          )
      )
      .include("previousOffer", (previous) => previous.select("slug"))
  );

const readApplication = async (client: TransactionClient, ref: string) => {
  const record = await client.orm.public.Application.with(
    applicationFragment(client)
  )
    .where(slugOrIdWhere(ref))
    .first();

  if (record === null) {
    throw applicationNotFoundError("application");
  }

  return Schema.decodeUnknownResult(applicationRecordSchema)(record);
};

const requireStudentProfile = async (
  client: TransactionClient,
  userId: string
) => {
  const studentId = toBigIntId(userId);

  if (studentId === null) {
    throw applicationValidationError("student_record_missing");
  }

  const profile = await client.orm.public.StudentProfile.select("id")
    .where({ userId: studentId })
    .first();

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

  const company = await client.orm.public.Company.select(
    "employerUserId",
    "id",
    "slug"
  )
    .where(slugOrIdWhere(actor.scopeId))
    .first();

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

  const representative = await client.orm.public.CompanyRepresentative.select(
    "id"
  )
    .where({
      companyId: company.id,
      isAuthorizedRepresentative: true,
      status: "active",
      userId: actorId,
    })
    .first();

  if (representative === null) {
    return false;
  }

  if (company.employerUserId === actorId) {
    return true;
  }

  const claim = await client.orm.public.EmployerClaim.select("id")
    .where({
      claimantId: actorId,
      companyId: company.id,
      status: "approved",
    })
    .first();

  return claim !== null;
};

const resolvePosting = async (client: TransactionClient, ref: string) => {
  const posting = await client.orm.public.Posting.with(
    studentPostingFragment(client)
  )
    .where(slugOrIdWhere(ref))
    .first();

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  return Schema.decodeUnknownResult(studentPostingRecordSchema)(posting);
};

type PostingRecord = StudentPostingRecord;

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
  const auditInput = await client.orm.public.AuditLog.select("newValues")
    .where({ action: "document.upload", entityType: "file" })
    .where((x) => or(x.entityId.eq(file.id), x.entitySlug.eq(file.slug)))
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .first();

  if (auditInput === null) {
    return Result.succeed(null);
  }

  return Result.map(
    Schema.decodeUnknownResult(auditNewValuesRowSchema)(auditInput),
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
  const file = await client.orm.public.File.select(
    "createdAt",
    "id",
    "originalFilename",
    "scanStatus",
    "slug",
    "uploadedById"
  )
    .where(slugOrIdWhere(input.ref))
    .first();

  if (file === null) {
    const problem = libraryDocumentProblemFor({ file: null, type: input.type });

    if (problem?.kind === "validation") {
      throw applicationValidationError(problem.reason);
    }

    throw applicationValidationError(documentValidationReason(input.type));
  }

  let profileResume = false;

  if (input.type === "resume") {
    const profile = await client.orm.public.StudentProfile.select(
      "resumeFileId"
    )
      .where({ userId: input.studentId })
      .first();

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

  const existing = await client.orm.public.Application.select("id")
    .where({ postingId: posting.id, studentId: input.studentId })
    .where((x) => x.status.in([...ongoingApplicationStatuses]))
    .first();

  if (existing !== null) {
    throw applicationConflictError("application_already_open");
  }

  const priorAttempt = await client.orm.public.Application.select(
    "slug",
    "status"
  )
    .where({ postingId: posting.id, studentId: input.studentId })
    .where((x) => x.status.in(["rejected", "withdrawn"]))
    .orderBy((x) => x.appliedAt.desc())
    .first();

  if (!posting.allowReapply && priorAttempt !== null) {
    throw applicationConflictError("reapply_not_allowed");
  }

  const priorAttemptCount = (
    await client.orm.public.Application.where({
      postingId: posting.id,
      studentId: input.studentId,
    }).aggregate((a) => ({ total: a.count() }))
  ).total;

  return Result.succeed({
    enrollment,
    priorAttempt,
    priorAttemptCount,
  });
};

const readOffer = async (client: TransactionClient, ref: string) => {
  const offer = await client.orm.public.Offer.with(offerFragment(client))
    .where(slugOrIdWhere(ref))
    .first();

  if (offer === null) {
    throw applicationNotFoundError("offer");
  }

  return Schema.decodeUnknownResult(offerRecordSchema)(offer);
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

    const company = await client.orm.public.Company.select(
      "employerUserId",
      "id",
      "slug"
    )
      .where(slugOrIdWhere(actor.scopeId))
      .first();

    if (
      company === null ||
      record.posting.companyId !== company.id ||
      !(await membershipActive(client, company, actor.userId))
    ) {
      return Result.succeed(null);
    }

    if (record.readAt === null) {
      const readAt = new Date();

      const updated = await client.orm.public.Application.select("id")
        .where({ id: record.id })
        .updateFirst({ readAt });

      if (updated.id === record.id) {
        return await employerDetailFor(client, { ...record, readAt });
      }
    }

    return await employerDetailFor(client, record);
  }

  return await employerDetailFor(client, record);
};

type ApplicationScope =
  | { readonly companyId: bigint; readonly kind: "company" }
  | { readonly kind: "all" }
  | { readonly kind: "student"; readonly studentId: bigint };

const applicationListFragment = (
  client: TransactionClient,
  scope: ApplicationScope | null,
  query: ApplicationsQuery
) => {
  const search = query.search.trim();
  const statuses =
    query.status === undefined ? null : applicationStatusesToDatabase(query.status);
  const postingRef = query.postingId;
  const branchId =
    query.branchId === undefined ? undefined : toBigIntId(query.branchId) ?? -1n;

  return client.orm.public.Application.fragment((application) =>
    application
      .with((q) =>
        scope === null || scope.kind === "all"
          ? undefined
          : scope.kind === "student"
            ? q.where({ studentId: scope.studentId })
            : q.where((x) =>
                x.posting.some((posting) =>
                  posting.companyId.eq(scope.companyId)
                )
              )
      )
      .with((q) =>
        search === ""
          ? undefined
          : q.where((x) =>
              or(
                x.posting.some((posting) =>
                  posting.positionTitle.ilike(`%${search}%`)
                ),
                x.posting.some((posting) =>
                  posting.company.some((company) =>
                    company.registeredName.ilike(`%${search}%`)
                  )
                )
              )
            )
      )
      .with((q) =>
        statuses === null ? undefined : q.where((x) => x.status.in(statuses))
      )
      .with((q) =>
        query.outcome === undefined
          ? undefined
          : q.where({ status: query.outcome })
      )
      .with((q) =>
        postingRef === undefined
          ? undefined
          : q.where((x) =>
              x.posting.some((posting) => slugOrIdWhere(postingRef)(posting))
            )
      )
      .with((q) =>
        branchId === undefined ? undefined : q.where({ branchId })
      )
      .with((q) =>
        query.read === "read" ? q.where((x) => x.readAt.isNotNull()) : undefined
      )
      .with((q) =>
        query.read === "unread" ? q.where((x) => x.readAt.isNull()) : undefined
      )
  );
};

const listScopeWhereFor = async (
  client: TransactionClient,
  actor: Actor
): Promise<ApplicationScope | null> => {
  if (actor.role === "student") {
    const studentId = toBigIntId(actor.userId);

    return studentId === null
      ? null
      : { kind: "student", studentId };
  }

  if (actor.role !== "company_representative") {
    return { kind: "all" };
  }

  if (
    actor.scopeType !== "company" ||
    actor.scopeId === null ||
    actor.scopeId.length === 0
  ) {
    return null;
  }

  const company = await client.orm.public.Company.select(
    "employerUserId",
    "id",
    "slug"
  )
    .where(slugOrIdWhere(actor.scopeId))
    .first();

  if (
    company === null ||
    !(await membershipActive(client, company, actor.userId))
  ) {
    return null;
  }

  return { companyId: company.id, kind: "company" };
};

const listScopeFor = async (
  client: TransactionClient,
  query: ApplicationsQuery
) => await listScopeWhereFor(client, query.actor);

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

  const decidedAt =
    input.status === "rejected" ? (input.now ?? new Date()) : null;
  const decidedById =
    input.status === "rejected" ? toBigIntId(input.actorId) : null;

  return {
    decidedAt,
    decidedById,
    rejectionReason: input.status === "rejected" ? input.note : null,
    status: dbStatus,
  };
};

const requireSendable = async (
  client: TransactionClient,
  current: ApplicationRecord,
  companyId: bigint
) => {
  if (current.posting.companyId !== companyId) {
    throw applicationNotFoundError("application");
  }

  const open = await client.orm.public.Offer.select("id")
    .where({ applicationId: current.id, status: "pending" })
    .first();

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

  await tx.orm.public.User.where({ id: studentId }).forUpdate().first();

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

  const releasedOffers = await tx.orm.public.Offer.select("id", "slug")
    .where({ applicationId: current.id, status: "pending" })
    .orderBy((x) => x.createdAt.asc())
    .all();

  const released = await tx.orm.public.Offer.where({
    applicationId: current.id,
    status: "pending",
  }).updateAndCount({
    respondedAt: now,
    resolvedById: studentId,
    status: "withdrawn",
    withdrawnReason: input.reason ?? "Application withdrawn",
  });

  await tx.orm.public.OfferExtensionRequest.where({
    applicationId: current.id,
    status: "pending",
  }).updateAndCount({
    decidedAt: now,
    decisionReason: "Application withdrawn",
    status: "superseded",
  });

  await Promise.all(
    releasedOffers.map(async (offer) => {
      await cancelOfferReminderJobs(tx, offer.slug);
    })
  );

  const withdrawn = await tx.orm.public.Application.where({
    id: current.id,
  })
    .where((x) => x.status.in([...withdrawableApplicationStatuses]))
    .updateAndCount((a, { fns }) => ({
      recordVersion: fns.raw`${a.recordVersion} + 1`.returns("pg/int4@1"),
      status: "withdrawn",
      withdrawalReason: input.reason,
      withdrawnAt: now,
    }));

  if (withdrawn !== 1) {
    throw applicationConflictError("application_not_withdrawable");
  }

  const cancelledResult = await cancelFutureInterviewsWithClient(tx, {
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    applicationIds: [current.id],
    kind: "withdrawal",
    now,
    reason: input.reason ?? "Application withdrawn.",
  });

  if (Result.isFailure(cancelledResult)) {
    return Result.fail(cancelledResult.failure);
  }

  const cancelled = cancelledResult.success;

  const auditEvents: ApplicationAuditEvent[] = [
    ...cancelled.auditEvents,
    {
      action: "application.withdraw",
      actorId: input.actor.userId,
      actorRole: "student",
      metadata: { releasedOffers: released },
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

  const profile = await db.orm.public.StudentProfile.select("id")
    .where({ userId: actorId })
    .first();

  if (profile === null) {
    throw applicationNotFoundError("student_profile");
  }

  return await runWithClient(db, async (tx) => {
    const created = await tx.orm.public.File.select("slug").create({
      mimeType: input.mimeType,
      originalFilename: input.fileName,
      scanStatus: "pending",
      sizeBytes: BigInt(input.sizeBytes),
      slug: randomUUID(),
      storageKey: input.storageKey,
      uploadedById: actorId,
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
  const postingRef = await tx.orm.public.Posting.select("companyId", "id")
    .where(slugOrIdWhere(input.postingId))
    .first();

  if (postingRef !== null) {
    await tx.orm.public.Company.where({ id: postingRef.companyId })
      .forShare()
      .first();
    await tx.orm.public.Posting.where({ id: postingRef.id }).forShare().first();
  }

  const decodedPosting = await resolvePosting(tx, input.postingId);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;
  const branch = selectedBranchFor(posting, input.branchId);

  if (branch !== null) {
    await tx.orm.public.PostingBranch.where({ id: branch.id })
      .forShare()
      .first();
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

  const createdRow = await tx.orm.public.Application.select("slug").create({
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
  });

  await tx.orm.public.ApplicationDraft.where({
    postingId: posting.id,
    studentId,
  }).deleteAndCount();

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
  const offers = await tx.orm.public.Offer.select("slug")
    .where({ applicationId: input.applicationId, status: "pending" })
    .orderBy((x) => x.createdAt.asc())
    .all();

  if (offers.length === 0) {
    return [] satisfies ApplicationAuditEvent[];
  }

  await tx.orm.public.Offer.where({
    applicationId: input.applicationId,
    status: "pending",
  }).updateAndCount({
    respondedAt: input.now,
    resolvedById: toBigIntId(input.actorId),
    status: "withdrawn",
    withdrawnReason: input.reason,
  });
  await tx.orm.public.OfferExtensionRequest.where({
    applicationId: input.applicationId,
    status: "pending",
  }).updateAndCount({
    decidedAt: input.now,
    decisionReason: "Application rejected",
    status: "superseded",
  });

  await Promise.all(
    offers.map(async (offer) => {
      await cancelOfferReminderJobs(tx, offer.slug);
    })
  );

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
  const outcome: InterviewCancellationOutcome = {
    auditEvents: [],
    cancellations: [],
    cancelledCount: 0,
    remindersCancelled: 0,
  };

  return outcome;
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
    const updated = await tx.orm.public.Application.where({
      id: current.id,
      recordVersion: current.recordVersion,
      status: current.status,
    }).updateAndCount((a, { fns }) => ({
      ...update,
      recordVersion: fns.raw`${a.recordVersion} + 1`.returns("pg/int4@1"),
    }));

    if (updated !== 1) {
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

  let cancelled: {
    auditEvents: readonly ApplicationAuditEvent[];
    cancellations: readonly CancelledInterviewNotice[];
  } = emptyInterviewCancellations();

  if (input.status === "rejected") {
    const cancelledResult = await cancelFutureInterviewsWithClient(tx, {
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      applicationIds: [current.id],
      kind: "rejection",
      now,
      reason: input.note ?? "Application rejected.",
    });

    if (Result.isFailure(cancelledResult)) {
      return Result.fail(cancelledResult.failure);
    }

    cancelled = cancelledResult.success;
  }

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

const assertOfferIssueAllowed = async (
  tx: TransactionClient,
  posting: PostingRecord,
  now: Date
) => {
  if (isPostingTakedownActive(posting.takedownStatus)) {
    throw applicationConflictError("posting_taken_down");
  }

  if (posting.archivedAt !== null) {
    throw applicationConflictError("posting_archived");
  }

  if (posting.status !== "published" && posting.status !== "closed") {
    throw applicationConflictError("posting_not_open");
  }

  await tx.orm.public.Company.where({ id: posting.company.id })
    .forShare()
    .first();

  const freshCompany = await tx.orm.public.Company.select(
    "archivedAt",
    "status",
    "suspendedAt",
    "vacantAt"
  )
    .where({ id: posting.company.id })
    .first();

  if (freshCompany === null || freshCompany.archivedAt !== null) {
    throw applicationConflictError("company_unavailable");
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

  if (companyEvidenceRestrictedFor(posting.company, now)) {
    throw applicationConflictError("evidence_restricted");
  }

  await tx.$queryRaw`SELECT id FROM postings WHERE id = ${posting.id} FOR UPDATE`;
};

const lockApplicationById = async (
  tx: TransactionClient,
  applicationId: bigint
) => {
  await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId} FOR UPDATE`;
};

const offerAuditMetadata = (issued: {
  noticeTarget: { responseDeadline: string; offerSlug: string };
  offer: { previousOfferId: string | null; versionNo: number };
  targetWarning: {
    confirmedPlacements: number;
    exceedsTarget: boolean;
    pendingOffers: number;
    projectedTotal: number;
    proposedOffers: number;
    target: number;
  } | null;
}) => ({
  responseDeadline: issued.noticeTarget.responseDeadline,
  offerVersion: issued.offer.versionNo,
  previousOfferId: issued.offer.previousOfferId,
  targetWarning:
    issued.targetWarning === null
      ? null
      : {
          confirmedPlacements: issued.targetWarning.confirmedPlacements,
          exceedsTarget: issued.targetWarning.exceedsTarget,
          pendingOffers: issued.targetWarning.pendingOffers,
          projectedTotal: issued.targetWarning.projectedTotal,
          proposedOffers: issued.targetWarning.proposedOffers,
          target: issued.targetWarning.target,
        },
});

const sendOfferInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["sendOffer"]>[0]
) => {
  const decodedInitial = await readApplication(tx, input.applicationId);

  if (Result.isFailure(decodedInitial)) {
    return Result.fail(decodedInitial.failure);
  }

  const initial = decodedInitial.success;
  await lockApplicationById(tx, initial.id);
  const decodedCurrent = await readApplication(tx, initial.slug);

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("application");
  }

  await requireSendable(tx, current, company.id);
  const decodedPosting = await resolvePosting(tx, current.posting.slug);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;
  await assertOfferIssueAllowed(tx, posting, input.now);

  const previousOffer = await tx.orm.public.Offer.select(
    "id",
    "slug",
    "status",
    "versionNo"
  )
    .where({ applicationId: current.id })
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .first();

  const issuedResult = await issueOfferInTransaction(tx, {
    actorId: input.actor.userId,
    application: {
      branchId: current.branchId,
      id: current.id,
      slug: current.slug,
      status: current.status,
      student: current.student,
    },
    branchId: input.branchId ?? null,
    companyPdfDocumentId: input.companyPdfDocumentId ?? null,
    deadline: input.responseDeadline,
    mode: "send",
    now: input.now,
    posting,
    previousOffer,
    senderNote: trimmedOrNull(input.senderNote),
  });

  if (Result.isFailure(issuedResult)) {
    return Result.fail(issuedResult.failure);
  }

  const issued = issuedResult.success;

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
        metadata: {
          ...offerAuditMetadata(issued),
          applicationId: current.slug,
        },
        outcome: "done",
        targetId: issued.offer.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    noticeTarget: Result.succeed(issued.noticeTarget),
    offer: toOffer({
      applicationSlug: current.slug,
      createdAt: issued.offer.createdAt,
      expiresAt: issued.offer.expiresAt,
      previousOfferId: issued.offer.previousOfferId,
      slug: issued.offer.slug,
      status: issued.offer.status,
      targetWarning: issued.targetWarning,
      versionNo: issued.offer.versionNo,
    }),
    targetWarning: Result.succeed(issued.targetWarning),
  });
};

const reissueContextFor = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["reissueOffer"]>[0]
) => {
  const decodedOffer = await readOffer(tx, input.offerId);

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("offer");
  }

  const offer = decodedOffer.success;

  if (offer.application.posting.companyId !== company.id) {
    throw applicationNotFoundError("offer");
  }

  await lockApplicationById(tx, offer.application.id);
  await tx.$queryRaw`SELECT id FROM offers WHERE id = ${offer.id} FOR UPDATE`;
  const decodedLockedOffer = await readOffer(tx, offer.slug);

  if (Result.isFailure(decodedLockedOffer)) {
    return Result.fail(decodedLockedOffer.failure);
  }

  return Result.succeed({
    company,
    predecessor: decodedLockedOffer.success,
  });
};

interface ReissuePredecessor {
  application: { id: bigint; slug: string; status: string };
  id: bigint;
  slug: string;
  status: string;
  versionNo: number;
}

const reissueStateFor = async (
  tx: TransactionClient,
  input: {
    company: { id: bigint };
    now: Date;
    predecessor: ReissuePredecessor;
  }
) => {
  const { predecessor } = input;

  const invalidPredecessor =
    predecessor.status === "accepted" ||
    (predecessor.status === "pending" &&
      predecessor.application.status !== "offered");

  if (invalidPredecessor) {
    throw applicationConflictError("offer_reissue_invalid");
  }

  const latestOffer = await tx.orm.public.Offer.select("id", "versionNo")
    .where({ applicationId: predecessor.application.id })
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .first();

  if (latestOffer === null || latestOffer.id !== predecessor.id) {
    throw applicationConflictError("offer_reissue_invalid");
  }

  const decodedCurrent = await readApplication(
    tx,
    predecessor.application.slug
  );

  if (Result.isFailure(decodedCurrent)) {
    return Result.fail(decodedCurrent.failure);
  }

  const current = decodedCurrent.success;

  if (current.posting.companyId !== input.company.id) {
    throw applicationNotFoundError("application");
  }

  const blockedStatuses = new Set([
    "offer_accepted",
    "rejected",
    "withdrawn",
    "closed",
  ]);

  if (blockedStatuses.has(current.status)) {
    throw applicationConflictError("offer_reissue_invalid");
  }

  const decodedPosting = await resolvePosting(tx, current.posting.slug);

  if (Result.isFailure(decodedPosting)) {
    return Result.fail(decodedPosting.failure);
  }

  const posting = decodedPosting.success;
  await assertOfferIssueAllowed(tx, posting, input.now);

  return Result.succeed({ current, posting });
};

const withdrawPredecessorForReissue = async (
  tx: TransactionClient,
  input: {
    actor: Actor;
    now: Date;
    predecessor: {
      application: { slug: string };
      id: bigint;
      slug: string;
      status: string;
    };
    reason: string | null;
  }
) => {
  if (input.predecessor.status === "pending") {
    const reason = input.reason ?? "Reissued with updated terms";

    const withdrawn = await tx.orm.public.Offer.where({
      id: input.predecessor.id,
      status: "pending",
    }).updateAndCount({
      respondedAt: input.now,
      resolvedById: toBigIntId(input.actor.userId),
      status: "withdrawn",
      withdrawnReason: reason,
    });

    if (withdrawn !== 1) {
      throw applicationConflictError("offer_reissue_invalid");
    }

    await cancelOfferReminderJobs(tx, input.predecessor.slug);
    await tx.orm.public.OfferExtensionRequest.where({
      offerId: input.predecessor.id,
      status: "pending",
    }).updateAndCount({
      decidedAt: input.now,
      decisionReason: "Offer reissued",
      status: "superseded",
    });

    return reason;
  }

  if (
    input.predecessor.status !== "withdrawn" &&
    input.predecessor.status !== "declined" &&
    input.predecessor.status !== "expired"
  ) {
    throw applicationConflictError("offer_reissue_invalid");
  }

  return null;
};

const reissueOfferInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["reissueOffer"]>[0]
) => {
  const context = await reissueContextFor(tx, input);

  if (Result.isFailure(context)) {
    return Result.fail(context.failure);
  }

  const { company, predecessor } = context.success;

  const state = await reissueStateFor(tx, {
    company,
    now: input.now,
    predecessor,
  });

  if (Result.isFailure(state)) {
    return Result.fail(state.failure);
  }

  const { current, posting } = state.success;
  const actorRole = input.actor.role;
  const reason = trimmedOrNull(input.reason);
  const auditEvents: ApplicationAuditEvent[] = [];

  const withdrawnReason = await withdrawPredecessorForReissue(tx, {
    actor: input.actor,
    now: input.now,
    predecessor,
    reason,
  });

  if (withdrawnReason !== null) {
    auditEvents.push({
      action: "offer.withdraw",
      actorId: input.actor.userId,
      actorRole,
      metadata: { applicationId: current.slug, reissued: true },
      outcome: "done",
      reason: withdrawnReason,
      targetId: predecessor.slug,
      targetType: "offer",
    });
  }

  const issuedResult = await issueOfferInTransaction(tx, {
    actorId: input.actor.userId,
    application: {
      branchId: current.branchId,
      id: current.id,
      slug: current.slug,
      status: current.status,
      student: current.student,
    },
    branchId: input.branchId ?? null,
    companyPdfDocumentId: input.companyPdfDocumentId ?? null,
    deadline: input.responseDeadline ?? defaultOfferResponseDeadline(input.now),
    mode: "reissue",
    now: input.now,
    posting,
    previousOffer: {
      id: predecessor.id,
      slug: predecessor.slug,
      status: predecessor.status,
      versionNo: predecessor.versionNo,
    },
    senderNote: trimmedOrNull(input.senderNote) ?? predecessor.senderNote,
  });

  if (Result.isFailure(issuedResult)) {
    return Result.fail(issuedResult.failure);
  }

  const issued = issuedResult.success;

  auditEvents.push({
    action: "offer.reissue",
    actorId: input.actor.userId,
    actorRole,
    metadata: {
      ...offerAuditMetadata(issued),
      applicationId: current.slug,
      previousOfferId: predecessor.slug,
    },
    outcome: "done",
    reason,
    targetId: issued.offer.slug,
    targetType: "offer",
  });

  const decodedRefreshed = await readApplication(tx, current.slug);

  if (Result.isFailure(decodedRefreshed)) {
    return Result.fail(decodedRefreshed.failure);
  }

  return Result.all({
    application: toRow(decodedRefreshed.success),
    auditEvents: Result.succeed(auditEvents),
    noticeTarget: Result.succeed(issued.noticeTarget),
    offer: toOffer({
      applicationSlug: current.slug,
      createdAt: issued.offer.createdAt,
      expiresAt: issued.offer.expiresAt,
      previousOfferId: issued.offer.previousOfferId,
      slug: issued.offer.slug,
      status: issued.offer.status,
      targetWarning: issued.targetWarning,
      versionNo: issued.offer.versionNo,
    }),
    targetWarning: Result.succeed(issued.targetWarning),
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

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("offer");
  }

  if (offer.application.posting.companyId !== company.id) {
    throw applicationNotFoundError("offer");
  }

  await lockApplicationById(tx, offer.application.id);
  await tx.$queryRaw`SELECT id FROM offers WHERE id = ${offer.id} FOR UPDATE`;
  const decodedLocked = await readOffer(tx, offer.slug);

  if (Result.isFailure(decodedLocked)) {
    return Result.fail(decodedLocked.failure);
  }

  const currentOffer = decodedLocked.success;

  if (currentOffer.status === "expired") {
    throw applicationConflictError("offer_expired");
  }

  if (currentOffer.status !== "pending") {
    throw applicationConflictError("offer_not_open");
  }

  if (offerExpiredAt(currentOffer.expiresAt, input.now)) {
    throw applicationConflictError("offer_expired");
  }

  const domainStatus = applicationStatusToDomain(
    currentOffer.application.status
  );

  if (!canTransition(domainStatus, "shortlisted")) {
    throw applicationConflictError("application_shortlist_transition_invalid");
  }

  const withdrawn = await tx.orm.public.Offer.where({
    id: currentOffer.id,
    status: "pending",
  }).updateAndCount({
    respondedAt: input.now,
    resolvedById: toBigIntId(input.actor.userId),
    status: "withdrawn",
    withdrawnReason: input.reason,
  });

  if (withdrawn !== 1) {
    throw applicationConflictError("offer_not_open");
  }

  await cancelOfferReminderJobs(tx, currentOffer.slug);
  await tx.orm.public.OfferExtensionRequest.where({
    offerId: currentOffer.id,
    status: "pending",
  }).updateAndCount({
    decidedAt: input.now,
    decisionReason: "Offer withdrawn",
    status: "superseded",
  });
  await tx.orm.public.Application.where({
    id: currentOffer.application.id,
  }).updateFirst({ status: "shortlisted" });

  const decodedRefreshed = await readApplication(
    tx,
    currentOffer.application.slug
  );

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
        metadata: {
          applicationId: currentOffer.application.slug,
          withdrawnReason: input.reason,
        },
        outcome: "done",
        reason: input.reason,
        targetId: currentOffer.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    noticeTarget: Result.succeed({
      applicationSlug: currentOffer.application.slug,
      companyName: currentOffer.application.posting.company.registeredName,
      offerSlug: currentOffer.slug,
      recipientEmail: currentOffer.application.student.email,
      recipientUserId: String(currentOffer.application.student.id),
      responseDeadline: (
        currentOffer.expiresAt ?? currentOffer.createdAt
      ).toISOString(),
      role: currentOffer.application.posting.positionTitle,
    }),
    offer: toOffer({
      applicationSlug: currentOffer.application.slug,
      createdAt: currentOffer.createdAt,
      expiresAt: currentOffer.expiresAt,
      previousOfferId:
        currentOffer.previousOffer?.slug ??
        (currentOffer.previousOfferId === null
          ? null
          : String(currentOffer.previousOfferId)),
      slug: currentOffer.slug,
      status: "withdrawn",
      targetWarning: null,
      versionNo: currentOffer.versionNo,
    }),
    targetWarning: Result.succeed(null),
  });
};

const respondOfferImpl = async (
  db: TransactionClient,
  input: Parameters<OfferManagementPortContract["respondOffer"]>[0]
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
          now: input.now,
          offerId: input.offerId,
          reason: trimmedOrNull(input.reason),
        })
      : await acceptStudentOffer(db, {
          actor: input.actor,
          alternateBranchAcknowledged:
            input.alternateBranchAcknowledged === true,
          now: input.now,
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
    placement: Result.succeed(outcome.placement ?? null),
    noticeTarget: Result.succeed(outcome.noticeTarget),
    interviewNotices: Result.succeed(outcome.interviewNotices ?? []),
    offer: toOffer({
      applicationSlug: outcome.applicationSlug,
      ...outcome.offer,
      targetWarning: null,
    }),
  });
};

const extensionViewOf = (row: {
  createdAt: Date;
  decidedAt: Date | null;
  decisionReason: string | null;
  reason: string | null;
  requestedUntil: Date;
  slug: string;
  status: string;
}) =>
  ({
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionReason: row.decisionReason,
    id: row.slug,
    reason: row.reason,
    requestedUntil: row.requestedUntil.toISOString(),
    status: row.status,
  }) satisfies OfferExtensionRequestView;

const getOfferGateFactsImpl = async (
  tx: TransactionClient,
  input: { offerId: string }
) => {
  const row = await tx.orm.public.Offer.select("offeredById")
    .include("application", (application) =>
      application.include("posting", (posting) =>
        posting.include("company", (company) => company.select("slug"))
      )
    )
    .where(slugOrIdWhere(input.offerId))
    .first();

  if (row === null) {
    return Result.succeed(null);
  }

  return Result.map(
    Schema.decodeUnknownResult(offerGateFactsRowSchema)(row),
    (facts) => ({
      companySlug: facts.application.posting.company.slug,
      offeredById: String(facts.offeredById),
    })
  );
};

const getOfferCompanyPdfImpl = async (
  tx: TransactionClient,
  input: { actor: Actor; offerId: string }
) => {
  const row = await tx.orm.public.Offer.where(slugOrIdWhere(input.offerId))
    .include("application", (application) =>
      application
        .select("status", "studentId")
        .include("posting", (posting) => posting.select("companyId"))
    )
    .include("companyPdfFile", (file) =>
      file.select(
        "mimeType",
        "originalFilename",
        "scanStatus",
        "slug",
        "storageKey"
      )
    )
    .include("reissuedOffers", (reissued) => reissued.select("id").limit(1))
    .first();

  if (row === null) {
    throw applicationNotFoundError("offer");
  }

  if (input.actor.role === "student") {
    const studentId = toBigIntId(input.actor.userId);

    if (studentId === null || row.application.studentId !== studentId) {
      throw applicationNotFoundError("offer");
    }
  } else if (input.actor.role === "company_representative") {
    const company = await resolveCompany(tx, input.actor);

    if (
      row.application.posting.companyId !== company.id ||
      !(await membershipActive(tx, company, input.actor.userId)) ||
      employerAccessRevoked(applicationOutcomeOf(row.application.status)) ||
      row.reissuedOffers.length > 0
    ) {
      throw applicationNotFoundError("offer");
    }
  } else {
    throw applicationNotFoundError("offer");
  }

  if (
    row.companyPdfFile === null ||
    row.companyPdfFile.scanStatus === "infected"
  ) {
    throw applicationNotFoundError("document");
  }

  return Result.succeed({
    fileName: row.companyPdfFile.originalFilename,
    mimeType: row.companyPdfFile.mimeType,
    storageKey: row.companyPdfFile.storageKey,
  });
};

const getApplicationOfferContextImpl = async (
  tx: TransactionClient,
  input: { actor: Actor; applicationId: string; now: Date }
) => {
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("application");
  }

  const rowInput = await tx.orm.public.Application.select(
    "branchId",
    "id",
    "slug",
    "status",
    "studentId",
    "termsSnapshot"
  )
    .include("posting", (posting) =>
      posting
        .select(
          "companyId",
          "id",
          "location",
          "positionTitle",
          "slug"
        )
        .include("branches", (branch) =>
          branch
            .select(
              "targetReachedAt",
              "keptOpenAt",
              "closedAt",
              "id",
              "target"
            )
            .orderBy((x) => x.id.asc())
            .include("location", (location) => location.select("address"))
        )
        .include("company", (company) => company.select("registeredName"))
    )
    .where(slugOrIdWhere(input.applicationId))
    .first();

  if (rowInput === null) {
    throw applicationNotFoundError("application");
  }

  const decodedRow = Schema.decodeUnknownResult(
    offerContextApplicationRowSchema
  )(rowInput);

  if (Result.isFailure(decodedRow)) {
    return Result.fail(decodedRow.failure);
  }

  const row = decodedRow.success;

  if (row.posting.companyId !== company.id) {
    throw applicationNotFoundError("application");
  }

  const offerInputs = await tx.orm.public.Offer.with(
    studentOfferFragment(tx)
  )
    .where({ applicationId: row.id })
    .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
    .all();

  const decodedOffers = Result.all(
    offerInputs.map((offer) =>
      Schema.decodeUnknownResult(studentOfferRecordSchema)(offer)
    )
  );

  if (Result.isFailure(decodedOffers)) {
    return Result.fail(decodedOffers.failure);
  }

  const offers = decodedOffers.success.map(toOfferHistoryItem);

  const extensionRequests = offers
    .flatMap((offer) => offer.extensionRequests)
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt));

  const branches: OfferBranchOption[] = await Promise.all(
    row.posting.branches.map(async (branch) => {
      const confirmedPlacements = await confirmedPlacementCountForBranch(tx, {
        branchId: branch.id,
        postingId: row.posting.id,
      });

      const pendingOffers = await validPendingOfferCountForBranch(tx, {
        branchId: branch.id,
        now: input.now,
        postingId: row.posting.id,
      });

      const warning = offerTargetWarningFor({
        confirmedPlacements,
        pendingOffers,
        proposedOffers: 1,
        target: branch.target,
      });

      return {
        address: branch.location.address,
        confirmedPlacements: warning.confirmedPlacements,
        exceedsTarget: warning.exceedsTarget,
        id: String(branch.id),
        isApplied: branch.id === row.branchId,
        pendingOffers: warning.pendingOffers,
        projectedTotal: warning.projectedTotal,
        proposedOffers: warning.proposedOffers,
        target: warning.target,
      } satisfies OfferBranchOption;
    })
  );

  const appliedBranch = branches.find((branch) => branch.isApplied);
  const hasPendingOffer = offers.some((offer) => offer.status === "pending");
  const domainStatus = applicationStatusToDomain(row.status);
  const canTransitionToOffer = canTransition(domainStatus, "offered");
  const canIssueOffer = canTransitionToOffer && !hasPendingOffer;
  let issueBlockedReason: string | null = null;

  if (hasPendingOffer) {
    issueBlockedReason = "application_offer_already_open";
  } else if (!canTransitionToOffer) {
    issueBlockedReason = "application_offer_transition_invalid";
  }

  return Result.succeed({
    applicationId: row.slug,
    appliedBranchId: row.branchId === null ? null : String(row.branchId),
    appliedLocation: appliedBranch?.address ?? row.posting.location,
    branches,
    canIssueOffer,
    companyName: row.posting.company.registeredName,
    defaultResponseDeadline: defaultOfferResponseDeadline(
      input.now
    ).toISOString(),
    extensionRequests,
    issueBlockedReason,
    offers,
    role: row.posting.positionTitle,
    submittedTerms: termsSnapshotOf(row.termsSnapshot),
  } satisfies ApplicationOfferContext);
};

const assertOpenOfferForExtension = (
  offer: {
    application: { status: string };
    expiresAt: Date | null;
    status: string;
  },
  now: Date
) => {
  if (offer.status === "expired" || offerExpiredAt(offer.expiresAt, now)) {
    throw applicationConflictError("offer_expired");
  }

  if (offer.status !== "pending") {
    throw applicationConflictError("offer_not_open");
  }

  if (offer.application.status !== "offered") {
    throw applicationConflictError("application_no_longer_open");
  }
};

const assertExtensionDeadlineLater = (input: {
  currentDeadline: Date;
  now: Date;
  requestedUntil: Date;
}) => {
  if (
    input.requestedUntil.getTime() <= input.now.getTime() ||
    input.requestedUntil.getTime() <= input.currentDeadline.getTime()
  ) {
    throw applicationValidationError("offer_extension_deadline_invalid");
  }
};

const requestOfferExtensionInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["requestOfferExtension"]>[0]
) => {
  const studentId = toBigIntId(input.actor.userId);

  if (studentId === null) {
    throw applicationNotFoundError("offer");
  }

  await tx.$queryRaw`SELECT id FROM users WHERE id = ${studentId} FOR UPDATE`;
  const decodedOffer = await readOffer(tx, input.offerId);

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;

  if (offer.application.studentId !== studentId) {
    throw applicationNotFoundError("offer");
  }

  await lockApplicationById(tx, offer.application.id);
  await tx.$queryRaw`SELECT id FROM offers WHERE id = ${offer.id} FOR UPDATE`;
  const decodedLocked = await readOffer(tx, offer.slug);

  if (Result.isFailure(decodedLocked)) {
    return Result.fail(decodedLocked.failure);
  }

  const current = decodedLocked.success;

  assertOpenOfferForExtension(current, input.now);
  assertExtensionDeadlineLater({
    currentDeadline: current.expiresAt ?? input.now,
    now: input.now,
    requestedUntil: input.requestedUntil,
  });

  const pendingRequest = await tx.orm.public.OfferExtensionRequest.select("id")
    .where({ offerId: current.id, status: "pending" })
    .first();

  if (pendingRequest !== null) {
    throw applicationConflictError("offer_extension_already_pending");
  }

  const reason = trimmedOrNull(input.reason);

  const created = await tx.orm.public.OfferExtensionRequest.select(
    "createdAt",
    "decidedAt",
    "decisionReason",
    "reason",
    "requestedUntil",
    "slug",
    "status"
  ).create({
    applicationId: current.applicationId,
    offerId: current.id,
    reason,
    requestedById: studentId,
    requestedUntil: input.requestedUntil,
    slug: randomUUID(),
    status: "pending",
  });

  const request = extensionViewOf(created);

  const decodedApplication = await readApplication(
    tx,
    current.application.slug
  );

  if (Result.isFailure(decodedApplication)) {
    return Result.fail(decodedApplication.failure);
  }

  const oldDeadline = (current.expiresAt ?? current.createdAt).toISOString();

  return Result.all({
    application: toRow(decodedApplication.success),
    auditEvents: Result.succeed([
      {
        action: "offer.extension_request",
        actorId: input.actor.userId,
        actorRole: "student",
        metadata: {
          applicationId: current.application.slug,
          requestId: request.id,
          requestedUntil: request.requestedUntil,
          responseDeadline: oldDeadline,
        },
        outcome: "done",
        reason,
        targetId: current.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    companyName: Result.succeed(
      current.application.posting.company.registeredName
    ),
    noticeTarget: Result.succeed(null),
    offer: toOffer({
      applicationSlug: current.application.slug,
      createdAt: current.createdAt,
      expiresAt: current.expiresAt,
      previousOfferId:
        current.previousOffer?.slug ??
        (current.previousOfferId === null
          ? null
          : String(current.previousOfferId)),
      slug: current.slug,
      status: current.status,
      targetWarning: null,
      versionNo: current.versionNo,
    }),
    request: Result.succeed(request),
  });
};

const assertDecidableExtension = (input: {
  now: Date;
  offer: { expiresAt: Date | null; status: string };
  requestStatus: string;
}) => {
  if (
    input.offer.status === "expired" ||
    offerExpiredAt(input.offer.expiresAt, input.now)
  ) {
    throw applicationConflictError("offer_expired");
  }

  if (input.offer.status !== "pending") {
    throw applicationConflictError("offer_not_open");
  }

  if (input.requestStatus !== "pending") {
    throw applicationConflictError("offer_extension_not_pending");
  }
};

const approveOfferExtensionInTransaction = async (
  tx: TransactionClient,
  input: {
    approvedDeadline?: Date | null | undefined;
    currentOffer: {
      application: {
        posting: {
          company: { registeredName: string };
          positionTitle: string;
        };
        slug: string;
        student: { email: string };
      };
      createdAt: Date;
      expiresAt: Date | null;
      id: bigint;
      slug: string;
    };
    now: Date;
    request: { id: bigint; requestedUntil: Date };
    requestId: bigint;
  }
) => {
  if (input.currentOffer.expiresAt === null) {
    throw applicationValidationError("offer_extension_deadline_invalid");
  }

  const nextDeadline = input.approvedDeadline ?? input.request.requestedUntil;

  if (
    !offerExtensionDeadlineValid({
      currentDeadline: input.currentOffer.expiresAt,
      nextDeadline,
      now: input.now,
    })
  ) {
    throw applicationValidationError("offer_extension_deadline_invalid");
  }

  await tx.orm.public.Offer.where({ id: input.currentOffer.id })
    .updateFirst({ expiresAt: nextDeadline });
  await tx.orm.public.OfferExtensionRequest.where({
    offerId: input.currentOffer.id,
    status: "pending",
  })
    .where((x) => x.id.neq(input.requestId))
    .updateAndCount({
      decidedAt: input.now,
      decisionReason: "Superseded by approved extension",
      status: "superseded",
    });
  await scheduleOfferReminders(tx, {
    applicationSlug: input.currentOffer.application.slug,
    companyName: input.currentOffer.application.posting.company.registeredName,
    deadline: nextDeadline,
    now: input.now,
    offerId: input.currentOffer.id,
    offerSlug: input.currentOffer.slug,
    recipientEmail: input.currentOffer.application.student.email,
    role: input.currentOffer.application.posting.positionTitle,
  });

  return nextDeadline.toISOString();
};

const decideOfferExtensionInTransaction = async (
  tx: TransactionClient,
  input: Parameters<OfferManagementPortContract["decideOfferExtension"]>[0]
) => {
  const requestInput = await tx.orm.public.OfferExtensionRequest.select(
    "applicationId",
    "id",
    "offerId",
    "reason",
    "requestedUntil",
    "slug",
    "status"
  )
    .where(slugOrIdWhere(input.requestId))
    .first();

  if (requestInput === null) {
    throw applicationNotFoundError("offer");
  }

  const decodedRequest = decodeRowResult(
    offerExtensionDecisionRowSchema,
    requestInput
  );

  if (Result.isFailure(decodedRequest)) {
    return Result.fail(decodedRequest.failure);
  }

  const request = decodedRequest.success;
  const decodedOffer = await readOffer(tx, request.offerId.toString());

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;
  const company = await resolveCompany(tx, input.actor);

  if (!(await membershipActive(tx, company, input.actor.userId))) {
    throw applicationNotFoundError("offer");
  }

  if (offer.application.posting.companyId !== company.id) {
    throw applicationNotFoundError("offer");
  }

  await lockApplicationById(tx, offer.application.id);
  await tx.$queryRaw`SELECT id FROM offers WHERE id = ${offer.id} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM offer_extension_requests WHERE id = ${request.id} FOR UPDATE`;
  const decodedLocked = await readOffer(tx, offer.slug);

  if (Result.isFailure(decodedLocked)) {
    return Result.fail(decodedLocked.failure);
  }

  const currentOffer = decodedLocked.success;

  assertDecidableExtension({
    now: input.now,
    offer: currentOffer,
    requestStatus: request.status,
  });
  const decisionReason = trimmedOrNull(input.reason);
  const actorId = toBigIntId(input.actor.userId);

  const oldDeadline = (
    currentOffer.expiresAt ?? currentOffer.createdAt
  ).toISOString();

  const newDeadline =
    input.decision === "approve"
      ? await approveOfferExtensionInTransaction(tx, {
          approvedDeadline: input.approvedDeadline,
          currentOffer,
          now: input.now,
          request,
          requestId: request.id,
        })
      : oldDeadline;

  const updatedRequest = await tx.orm.public.OfferExtensionRequest.select(
    "createdAt",
    "decidedAt",
    "decisionReason",
    "reason",
    "requestedUntil",
    "slug",
    "status"
  )
    .where({ id: request.id })
    .updateFirst({
      decidedAt: input.now,
      decidedById: actorId,
      decisionReason,
      status: input.decision === "approve" ? "approved" : "denied",
    });

  const requestView = extensionViewOf(updatedRequest);

  const action =
    input.decision === "approve" ? "offer.extend" : "offer.extension_denied";

  const auditReason =
    input.decision === "approve"
      ? `Deadline extended from ${oldDeadline} to ${newDeadline}.`
      : (decisionReason ?? "Extension request declined.");

  const decodedApplication = await readApplication(
    tx,
    currentOffer.application.slug
  );

  if (Result.isFailure(decodedApplication)) {
    return Result.fail(decodedApplication.failure);
  }

  const refreshedOffer = await readOffer(tx, currentOffer.slug);

  if (Result.isFailure(refreshedOffer)) {
    return Result.fail(refreshedOffer.failure);
  }

  const nextOffer = refreshedOffer.success;

  return Result.all({
    application: toRow(decodedApplication.success),
    auditEvents: Result.succeed([
      {
        action,
        actorId: input.actor.userId,
        actorRole: "company_representative",
        metadata: {
          applicationId: currentOffer.application.slug,
          newDeadline,
          oldDeadline,
          requestId: requestView.id,
          responseDeadline: newDeadline,
        },
        outcome: "done",
        reason: auditReason,
        targetId: currentOffer.slug,
        targetType: "offer",
      },
    ] satisfies ApplicationAuditEvent[]),
    companyName: Result.succeed(
      currentOffer.application.posting.company.registeredName
    ),
    noticeTarget: Result.succeed({
      applicationSlug: currentOffer.application.slug,
      companyName: currentOffer.application.posting.company.registeredName,
      offerSlug: currentOffer.slug,
      recipientEmail: currentOffer.application.student.email,
      recipientUserId: String(currentOffer.application.student.id),
      responseDeadline: newDeadline,
      role: currentOffer.application.posting.positionTitle,
    }),
    offer: toOffer({
      applicationSlug: currentOffer.application.slug,
      createdAt: nextOffer.createdAt,
      expiresAt: nextOffer.expiresAt,
      previousOfferId:
        nextOffer.previousOffer?.slug ??
        (nextOffer.previousOfferId === null
          ? null
          : String(nextOffer.previousOfferId)),
      slug: nextOffer.slug,
      status: nextOffer.status,
      targetWarning: null,
      versionNo: nextOffer.versionNo,
    }),
    request: Result.succeed(requestView),
  });
};

const listDueOfferReminderJobsImpl = async (
  tx: TransactionClient,
  input: { now: Date }
) => {
  const rows = await tx.orm.public.Job.select("id", "payload")
    .where({ jobType: "offer_reminder", status: "pending" })
    .where((x) => x.nextAttemptAt.lte(input.now))
    .orderBy([(x) => x.nextAttemptAt.asc(), (x) => x.id.asc()])
    .limit(100)
    .all();

  const decodedRows = Result.all(
    rows.map((row) => decodeRowResult(offerReminderJobRowSchema, row))
  );

  if (Result.isFailure(decodedRows)) {
    return Result.fail(decodedRows.failure);
  }

  const jobs = decodedRows.success.flatMap((row) => {
    const payload = Schema.decodeUnknownOption(offerReminderJobPayloadSchema)(
      row.payload
    );

    if (Option.isNone(payload)) {
      return [];
    }

    return [
      {
        applicationSlug: payload.value.applicationSlug,
        companyName: payload.value.companyName,
        deadline: payload.value.deadline,
        id: String(row.id),
        kind: payload.value.kind,
        offerSlug: payload.value.offerSlug,
        recipientEmail: payload.value.recipientEmail,
        recipientUserId: "",
        role: payload.value.role,
      },
    ];
  });

  return Result.succeed(jobs);
};

const processOfferReminderJobImpl = async (
  tx: TransactionClient,
  input: { jobId: string; now: Date }
) => {
  const jobId = toBigIntId(input.jobId);

  if (jobId === null) {
    return Result.succeed(null);
  }

  const job = await tx.orm.public.Job.select(
    "id",
    "nextAttemptAt",
    "payload",
    "status"
  )
    .where({ id: jobId, jobType: "offer_reminder" })
    .first();

  if (
    job === null ||
    job.status !== "pending" ||
    (job.nextAttemptAt !== null &&
      job.nextAttemptAt.getTime() > input.now.getTime())
  ) {
    return Result.succeed(null);
  }

  const payload = Schema.decodeUnknownOption(offerReminderJobPayloadSchema)(
    job.payload
  );

  if (Option.isNone(payload)) {
    await tx.orm.public.Job.where({ id: job.id }).updateFirst({
      completedAt: input.now,
      status: "completed",
    });

    return Result.succeed(null);
  }

  const offerInput = await tx.orm.public.Offer.select(
    "expiresAt",
    "id",
    "slug",
    "status"
  )
    .include("application", (application) =>
      application
        .select("slug", "status")
        .include("student", (student) => student.select("email", "id"))
    )
    .where({ slug: payload.value.offerSlug })
    .first();

  if (offerInput === null) {
    await tx.orm.public.Job.where({ id: job.id }).updateFirst({
      completedAt: input.now,
      status: "completed",
    });

    return Result.succeed(null);
  }

  const decodedOffer = Schema.decodeUnknownResult(
    offerReminderOfferRowSchema
  )(offerInput);

  if (Result.isFailure(decodedOffer)) {
    return Result.fail(decodedOffer.failure);
  }

  const offer = decodedOffer.success;
  const deadline = offer.expiresAt;

  if (
    offer.status !== "pending" ||
    offer.application.status !== "offered" ||
    deadline === null ||
    deadline.toISOString() !== payload.value.deadline ||
    offerExpiredAt(deadline, input.now) ||
    (payload.value.kind === "24h" &&
      input.now.getTime() >= deadline.getTime() - 2 * 3_600_000)
  ) {
    await tx.orm.public.Job.where({ id: job.id }).updateFirst({
      completedAt: input.now,
      status: "completed",
    });

    return Result.succeed(null);
  }

  await tx.orm.public.Job.where({ id: job.id }).updateFirst({
    completedAt: input.now,
    leaseExpiresAt: null,
    status: "completed",
  });

  return Result.succeed({
    applicationSlug: offer.application.slug,
    companyName: payload.value.companyName,
    deadline: deadline.toISOString(),
    kind: payload.value.kind,
    offerSlug: offer.slug,
    recipientEmail: offer.application.student.email,
    recipientUserId: String(offer.application.student.id),
    role: payload.value.role,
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

  const users = await db.orm.public.User.select("email", "id")
    .where((x) => x.id.in([...representativeIds]))
    .orderBy((x) => x.id.asc())
    .all();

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
  const posting = await db.orm.public.Posting.select(
    "id",
    "positionTitle",
    "slug"
  )
    .include("company", (company) =>
      company
        .select("employerUserId", "registeredName")
        .include("companyRepresentatives", (representative) =>
          representative
            .select("userId")
            .where({ status: "active" })
            .with((q) => q.where((x) => x.userId.isNotNull()))
        )
    )
    .where({ archivedAt: null })
    .where(slugOrIdWhere(input.postingId))
    .first();

  if (posting === null) {
    throw applicationNotFoundError("posting");
  }

  const representativeRecipients = await postingCompanyRecipients(
    db,
    posting.company
  );

  const applications = await db.orm.public.Application.select("id", "slug")
    .include("student", (student) => student.select("email", "id"))
    .where({ postingId: posting.id })
    .orderBy((x) => x.id.asc())
    .all();

  const studentRecipients = postingStudentRecipients(applications);

  const cancelledResult = await cancelFutureInterviewsWithClient(db, {
    actorId: input.actorId,
    actorRole: input.actorRole,
    kind: "takedown",
    now: input.now,
    postingId: posting.id,
    reason: "The posting is no longer available.",
  });

  if (Result.isFailure(cancelledResult)) {
    return Result.fail(cancelledResult.failure);
  }

  const cancelled = cancelledResult.success;

  return Result.succeed({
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
  });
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
      return await tx.orm.public.Application.with(
        applicationFragment(tx)
      )
        .where(slugOrIdWhere(item.applicationId))
        .first();
    })
  );

  const records = recordInputs.filter(
    (record): record is NonNullable<typeof record> => record !== null
  );

  if (records.length !== recordInputs.length) {
    throw applicationNotFoundError("application");
  }

  return Result.all(
    records.map((record) =>
      Schema.decodeUnknownResult(applicationRecordSchema)(record)
    )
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

  return await tx.orm.public.Offer.select(
    "applicationId",
    "id",
    "slug"
  )
    .where((x) => x.applicationId.in(plans.map((plan) => plan.record.id)))
    .where({ status: "pending" })
    .orderBy([(x) => x.applicationId.asc(), (x) => x.createdAt.asc()])
    .all();
};

const applyBulkUpdates = async (
  tx: TransactionClient,
  plans: readonly BulkUpdatePlan[]
) =>
  await Promise.all(
    plans.map(async (plan) => {
      const updated = await tx.orm.public.Application.where({
        id: plan.record.id,
        recordVersion: plan.record.recordVersion,
        status: plan.record.status,
      }).updateAndCount((a, { fns }) => ({
        ...plan.update,
        recordVersion: fns.raw`${a.recordVersion} + 1`.returns("pg/int4@1"),
      }));

      return updated === 1;
    })
  );

const releaseBulkOffers = async (
  tx: TransactionClient,
  input: BulkInput,
  offers: readonly { applicationId: bigint; id: bigint; slug: string }[]
) => {
  if (offers.length === 0) {
    return;
  }

  const ids = offers.map((offer) => offer.id);

  await tx.orm.public.Offer.where((x) => x.id.in(ids))
    .where({ status: "pending" })
    .updateAndCount({
      respondedAt: input.now,
      resolvedById: toBigIntId(input.actor.userId),
      status: "withdrawn",
      withdrawnReason: "Application rejected in bulk",
    });
  await tx.orm.public.OfferExtensionRequest.where((x) => x.offerId.in(ids))
    .where({ status: "pending" })
    .updateAndCount({
      decidedAt: input.now,
      decisionReason: "Application rejected",
      status: "superseded",
    });

  await Promise.all(
    offers.map(async (offer) => {
      await cancelOfferReminderJobs(tx, offer.slug);
    })
  );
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

  let cancelled: {
    auditEvents: readonly ApplicationAuditEvent[];
    cancellations: readonly CancelledInterviewNotice[];
  } = emptyInterviewCancellations();

  if (input.status === "rejected") {
    const cancelledResult = await cancelFutureInterviewsWithClient(tx, {
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      applicationIds: successfulPlans.map((plan) => plan.record.id),
      kind: "rejection",
      now: input.now,
      reason: input.reason ?? "Application rejected.",
    });

    if (Result.isFailure(cancelledResult)) {
      return Result.fail(cancelledResult.failure);
    }

    cancelled = cancelledResult.success;
  }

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
      const recordInput = await tx.orm.public.Application.with(
        applicationFragment(tx)
      )
        .where(slugOrIdWhere(applicationId))
        .first();

      if (recordInput === null) {
        throw applicationValidationError("application_compare_unavailable");
      }

      const decoded = Schema.decodeUnknownResult(applicationRecordSchema)(
        recordInput
      );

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

  const fileInput = await tx.orm.public.File.select(
    "mimeType",
    "originalFilename",
    "scanStatus",
    "storageKey"
  )
    .where({ slug: input.documentId })
    .first();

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
      dbResultCall(
        "posting_takedown",
        async () => await applyPostingTakedownImpl(db, input)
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
          previousInterview: outcome.success.previousInterview,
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
        const record = await db.orm.public.Application.with(
          applicationFragment(db)
        )
          .where(slugOrIdWhere(input.applicationId))
          .first();

        if (record === null) {
          return Result.succeed(null);
        }

        const decodedRecord = Schema.decodeUnknownResult(
          applicationRecordSchema
        )(record);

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
        const scope = await listScopeFor(db, query);

        if (scope === null) {
          return Result.succeed([] satisfies ApplicationRow[]);
        }

        const records = await db.orm.public.Application.with(
          applicationListFragment(db, scope, query)
        )
          .orderBy((x) => x.appliedAt.desc())
          .all();

        const decoded = Result.all(
          records.map((record) =>
            Schema.decodeUnknownResult(applicationRecordSchema)(record)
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

    decideOfferExtension: (input) =>
      dbResultCall(
        "decide_offer_extension",
        async () => await decideOfferExtensionInTransaction(db, input)
      ),

    getApplicationOfferContext: (input) =>
      dbResultCall(
        "read_offer_context",
        async () => await getApplicationOfferContextImpl(db, input)
      ),

    getOfferCompanyPdf: (input) =>
      dbResultCall(
        "read_offer_document",
        async () => await getOfferCompanyPdfImpl(db, input)
      ),

    getOfferGateFacts: (input) =>
      dbResultCall(
        "read_offer",
        async () => await getOfferGateFactsImpl(db, input)
      ),

    listDueOfferReminderJobs: (input) =>
      dbResultCall(
        "offer_reminders",
        async () => await listDueOfferReminderJobsImpl(db, input)
      ),

    processOfferReminderJob: (input) =>
      dbResultCall(
        "offer_reminders",
        async () => await processOfferReminderJobImpl(db, input)
      ),

    reissueOffer: (input) =>
      dbResultCall(
        "reissue_offer",
        async () => await reissueOfferInTransaction(db, input)
      ),

    requestOfferExtension: (input) =>
      dbResultCall(
        "request_offer_extension",
        async () => await requestOfferExtensionInTransaction(db, input)
      ),

    placementRecipients: (slugs) =>
      dbResultCall("answer_offer", async () =>
        Result.succeed(await placementRecipients(db, slugs))
      ),
    closeRecruitment: (input) =>
      dbResultCall("answer_offer", async () => {
        const events: Parameters<typeof closeCompetingRecordsFor>[1]["events"] =
          [];

        const closed = await closeCompetingRecordsFor(db, {
          ...input,
          events,
          actorId: String(input.studentId),
        });

        if (Result.isFailure(closed)) {
          return Result.fail(closed.failure);
        }

        const value = closed.success;

        return Result.succeed({
          auditEvents: events,
          interviewNotices: value.interviewNotices,
          closedApplicationSlugs: value.competingApplications.map(
            (row) => row.slug
          ),
          withdrawnOfferSlugs: value.pendingCompetingOffers.map(
            (row) => row.slug
          ),
        });
      }),
    respondOffer: (input) =>
      dbResultCall(
        "answer_offer",
        async () => await respondOfferImpl(db, input)
      ),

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
        async () =>
          await loadStudentOfferDetail(
            db,
            input.actor,
            input.offerId,
            input.now
          )
      ),

    getStudentPublicKey: (input) =>
      Effect.tryPromise({
        catch: (cause) => asApplicationError(cause, "read_account_key"),
        try: async () => {
          const studentId = toBigIntId(input.actor.userId);

          if (studentId === null) {
            throw applicationNotFoundError("student_account");
          }

          const user = await db.orm.public.User.select("slug")
            .where({ id: studentId })
            .first();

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
    decideOfferExtension: (input) =>
      runOnRepository((repo) => repo.decideOfferExtension(input)),
    getApplicationOfferContext: (input) =>
      runOnRepository((repo) => repo.getApplicationOfferContext(input)),
    getOfferCompanyPdf: (input) =>
      runOnRepository((repo) => repo.getOfferCompanyPdf(input)),
    getOfferGateFacts: (input) =>
      runOnRepository((repo) => repo.getOfferGateFacts(input)),
    listDueOfferReminderJobs: (input) =>
      runOnRepository((repo) => repo.listDueOfferReminderJobs(input)),
    processOfferReminderJob: (input) =>
      runOnRepository((repo) => repo.processOfferReminderJob(input)),
    reissueOffer: (input) =>
      runOnRepository((repo) => repo.reissueOffer(input)),
    requestOfferExtension: (input) =>
      runOnRepository((repo) => repo.requestOfferExtension(input)),
    placementRecipients: (slugs) =>
      runOnRepository((repo) => repo.placementRecipients(slugs)),
    closeRecruitment: (input) =>
      runOnRepository((repo) => repo.closeRecruitment(input)),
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
