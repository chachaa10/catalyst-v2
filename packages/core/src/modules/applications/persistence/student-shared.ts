import type { Database, Condition } from "@catalyst-v2/db";
import { or } from "@catalyst-v2/db";
import type { Models } from "@catalyst-v2/db/generated8";
import type { ApplicationDatabaseReason } from "@core/modules/applications/application/application-errors";
import {
  applicationConflictError,
  applicationDatabaseError,
  applicationValidationError,
  isApplicationError,
} from "@core/modules/applications/application/application-errors";
import { firstEligibilityProblemFor } from "@core/modules/applications/domain/application-rules";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRowResult } from "@core/shared/persistence-row";
import { Option, Result, Schema } from "effect";

import type { Contract } from "../../../../../db/prisma/generated8/contract.d.js";
import type {
  studentApplicationRecordSchema,
  studentOfferRecordSchema,
  studentPostingRecordSchema,
} from "./application-row-schemas";
import {
  adviserAssignmentScopeSchema,
  enrollmentRecordSchema,
  placementSummarySchema,
} from "./application-row-schemas";

const databaseErrorInfoSchema = Schema.Struct({
  cause: Schema.optional(Schema.Unknown),
  code: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  sqlState: Schema.optional(Schema.String),
  meta: Schema.optional(
    Schema.Struct({
      constraint: Schema.optional(Schema.String),
      target: Schema.optional(
        Schema.Union([Schema.String, Schema.Array(Schema.String)])
      ),
    })
  ),
});

type DatabaseErrorInfo = Schema.Schema.Type<typeof databaseErrorInfoSchema>;

const uniqueApplicationViolation = (info: DatabaseErrorInfo) => {
  if (info.code !== "P2002" && info.sqlState !== "23505") {
    return false;
  }

  const target = info.meta?.target;
  const targetText = Array.isArray(target) ? target.join(" ") : (target ?? "");

  const hasTarget =
    targetText.includes("student_id") && targetText.includes("posting_id");

  const mentionsConstraint =
    info.meta?.constraint?.includes("uq_one_ongoing_application") ?? false;

  const mentionsMessage =
    info.message?.includes("uq_one_ongoing_application") ?? false;

  return hasTarget || mentionsConstraint || mentionsMessage;
};

const uniquePendingOfferViolation = (info: DatabaseErrorInfo) => {
  if (info.code !== "P2002" && info.sqlState !== "23505") {
    return false;
  }

  return (
    (info.meta?.constraint?.includes("uq_one_pending_offer_per_application") ??
      false) ||
    (info.message?.includes("uq_one_pending_offer_per_application") ?? false)
  );
};

export type TransactionClient = Pick<
  Database,
  "orm" | "sql" | "raw" | "query" | "execute"
>;

export const ongoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

export { ongoingApplicationStatuses } from "./competing-records";

export const applicationDocumentUploadTypes = [
  "endorsement_letter",
  "other",
  "resume",
] as const;

export type ApplicationDocumentUploadType =
  (typeof applicationDocumentUploadTypes)[number];

export const terminalApplicationStatuses: Models.public_Application["status"][] =
  ["offer_accepted", "rejected", "withdrawn", "closed"];

export const outstandingExternalRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const;

export const activeStudentApplicationStatuses: Models.public_Application["status"][] =
  [
    "submitted",
    "under_review",
    "shortlisted",
    "offered",
    "offer_declined",
    "expired",
  ];

export const withdrawableApplicationStatuses: Models.public_Application["status"][] =
  [
    "submitted",
    "under_review",
    "shortlisted",
    "offered",
    "offer_declined",
    "expired",
  ];

export const asApplicationError = (
  cause: unknown,
  reason: ApplicationDatabaseReason
) => {
  if (isApplicationError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isApplicationError(cause.cause)) {
    return cause.cause;
  }

  const directInfo = Option.getOrUndefined(
    Schema.decodeUnknownOption(databaseErrorInfoSchema)(cause)
  );

  const wrappedCause = cause instanceof Error ? cause.cause : undefined;

  const wrappedInfo = Option.getOrUndefined(
    Schema.decodeUnknownOption(databaseErrorInfoSchema)(wrappedCause)
  );

  if (
    (directInfo !== undefined && uniqueApplicationViolation(directInfo)) ||
    (wrappedInfo !== undefined && uniqueApplicationViolation(wrappedInfo))
  ) {
    return applicationConflictError("application_already_open");
  }

  if (
    (directInfo !== undefined && uniquePendingOfferViolation(directInfo)) ||
    (wrappedInfo !== undefined && uniquePendingOfferViolation(wrappedInfo))
  ) {
    return applicationConflictError("application_offer_already_open");
  }

  return applicationDatabaseError(reason, cause);
};

interface SlugIdFields {
  id: { eq: (value: bigint) => Condition<Contract> };
  slug: { eq: (value: string) => Condition<Contract> };
}

export const slugOrIdWhere =
  (value: string) =>
  <R extends SlugIdFields>(row: R): Condition<Contract> =>
    isNumericId(value)
      ? or(row.slug.eq(value), row.id.eq(BigInt(value)))
      : row.slug.eq(value);

export const firstEligibilityConflictFor = (input: {
  enrollment: EnrollmentRecord | null;
  hasPlacement: boolean;
  posting: StudentPostingRecord;
}) => {
  const first = firstEligibilityProblemFor(input);

  return first === null
    ? null
    : applicationConflictError(first.reason, first.requiredYearLevel);
};

const programDisplayFields = [
  "abbreviation",
  "id",
  "name",
  "ojtStartYear",
  "requiredHoursDefault",
  "slug",
] as const;

export const studentPostingFragment = (db: TransactionClient) =>
  db.orm.public.Posting.fragment((posting) =>
    posting
      .select(
        "applicationRequirements",
        "allowanceCategory",
        "allowanceCentavos",
        "allowReapply",
        "archivedAt",
        "availableSlots",
        "branchBased",
        "companyId",
        "deadline",
        "department",
        "description",
        "eligibleAllPrograms",
        "expectedStartDate",
        "id",
        "location",
        "positionTitle",
        "qualifications",
        "responsibilities",
        "reviewReason",
        "schedule",
        "slug",
        "status",
        "takedownStatus",
        "workArrangement"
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
        company
          .select(
            "address",
            "archivedAt",
            "contactEmail",
            "contactPhone",
            "description",
            "employerUserId",
            "id",
            "industry",
            "registeredName",
            "slug",
            "status",
            "suspendedAt",
            "vacantAt",
            "website"
          )
          .include("evidenceObligations", (obligation) =>
            obligation.select(
              "corrections",
              "expiry",
              "extensionStart",
              "pending",
              "required",
              "submitted"
            )
          )
          .include("companyRepresentatives", (representative) =>
            representative
              .select("fullName")
              .where({ status: "active" })
              .orderBy((x) => x.createdAt.desc())
              .limit(1)
          )
      )
      .include("postingPrograms", (postingProgram) =>
        postingProgram
          .select("programId")
          .orderBy((x) => x.programId.asc())
          .include("program", (program) =>
            program.select(...programDisplayFields)
          )
      )
      .include("postingSkills", (postingSkill) =>
        postingSkill
          .select("skillType")
          .orderBy((x) => x.id.asc())
          .include("skill", (skill) => skill.select("name", "slug"))
      )
  );

export type StudentPostingRecord = Schema.Schema.Type<
  typeof studentPostingRecordSchema
>;

export const studentOfferFragment = (db: TransactionClient) =>
  db.orm.public.Offer.fragment((offer) =>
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
          .select(
            "branchId",
            "enrollmentId",
            "id",
            "slug",
            "status",
            "studentId"
          )
          .include("branch", (branch) =>
            branch
              .select("id")
              .include("location", (location) => location.select("address"))
          )
          .include("student", (student) =>
            student.select("email", "id", "name")
          )
          .include("posting", (posting) =>
            posting.with(studentPostingFragment(db))
          )
      )
      .include("companyPdfFile", (file) =>
        file.select("originalFilename", "scanStatus", "slug")
      )
      .include("extensionRequests", (request) =>
        request
          .select(
            "createdAt",
            "decidedAt",
            "decisionReason",
            "id",
            "reason",
            "requestedUntil",
            "slug",
            "status"
          )
          .orderBy((x) => x.createdAt.desc())
      )
      .include("previousOffer", (previous) => previous.select("slug"))
  );

export type StudentOfferRecord = Schema.Schema.Type<
  typeof studentOfferRecordSchema
>;

export const studentApplicationFragment = (db: TransactionClient) =>
  db.orm.public.Application.fragment((application) =>
    application
      .select(
        "acknowledgedAt",
        "acknowledgmentText",
        "acknowledgmentVersion",
        "appliedAt",
        "branchId",
        "coverNote",
        "decidedAt",
        "documentsSnapshot",
        "endorsementFileId",
        "enrollmentId",
        "id",
        "postingId",
        "rejectionReason",
        "resumeFileId",
        "slug",
        "status",
        "studentId",
        "termsSnapshot",
        "withdrawalReason"
      )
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
          .select(
            "id",
            "programId",
            "sectionId",
            "status",
            "termId",
            "yearLevel"
          )
          .include("program", (program) =>
            program.select(...programDisplayFields)
          )
          .include("section", (section) =>
            section.select("generatedName", "id", "slug")
          )
          .include("term", (term) => term.select("id", "name", "status"))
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
      .include("placement", (placement) =>
        placement
          .select("id", "requiredHoursSnapshot", "slug", "status")
          .include("adviser", (adviser) => adviser.select("name"))
      )
      .include("posting", (posting) => posting.with(studentPostingFragment(db)))
      .include("resumeFile", (file) =>
        file.select(
          "createdAt",
          "id",
          "originalFilename",
          "scanStatus",
          "sizeBytes",
          "slug"
        )
      )
      .include("student", (student) =>
        student.select(
          "email",
          "givenName",
          "id",
          "name",
          "phoneNumber",
          "slug",
          "surname"
        )
      )
  );

export type StudentApplicationRecord = Schema.Schema.Type<
  typeof studentApplicationRecordSchema
>;

export const enrollmentDisplayFragment = (db: TransactionClient) =>
  db.orm.public.Enrollment.fragment((enrollment) =>
    enrollment
      .select("id", "programId", "sectionId", "status", "termId", "yearLevel")
      .include("program", (program) => program.select(...programDisplayFields))
      .include("section", (section) =>
        section.select("generatedName", "id", "slug")
      )
      .include("term", (term) => term.select("id", "name", "status"))
  );

export type EnrollmentRecord = Schema.Schema.Type<
  typeof enrollmentRecordSchema
>;

export const activeEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint,
  enrollmentId?: bigint | null
) => {
  const query = client.orm.public.Enrollment.with(
    enrollmentDisplayFragment(client)
  )
    .where((x) => x.status.eq("enrolled"))
    .with((q) =>
      enrollmentId === undefined || enrollmentId === null
        ? q.where((x) => x.id.gt(0n))
        : q.where({ id: enrollmentId })
    )
    .with((q) => q.where((x) => x.term.some((t) => t.status.eq("active"))))
    .orderBy((x) => x.enrolledAt.desc());

  const record = await query.where({ studentId }).first();

  return record === null
    ? Result.succeed(null)
    : Schema.decodeUnknownResult(enrollmentRecordSchema)(record);
};

export const cohortSnapshotFor = async (
  client: TransactionClient,
  enrollment: Pick<EnrollmentRecord, "programId" | "termId">,
  fallbackRequiredHours: number
) => {
  const setting = await client.orm.public.ProgramCohortSettings.where({
    programId: enrollment.programId,
    termId: enrollment.termId,
  }).first();

  return {
    creditCeilingHoursSnapshot: setting?.creditCeilingHours ?? null,
    pefThresholdHoursSnapshot: setting?.pefThresholdHours ?? null,
    requiredHoursSnapshot: setting?.requiredHours ?? fallbackRequiredHours,
  };
};

export const latestEnrollmentFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const record = await client.orm.public.Enrollment.with(
    enrollmentDisplayFragment(client)
  )
    .where({ studentId })
    .orderBy((x) => x.enrolledAt.desc())
    .first();

  return record === null
    ? Result.succeed(null)
    : Schema.decodeUnknownResult(enrollmentRecordSchema)(record);
};

export const ongoingPlacementFor = async (
  client: TransactionClient,
  studentId: bigint
) => {
  const record = await client.orm.public.Placement.select(
    "id",
    "slug",
    "status"
  )
    .where((x) => x.status.in([...ongoingPlacementStatuses]))
    .where({ studentId })
    .first();

  return record === null
    ? Result.succeed(null)
    : decodeRowResult(placementSummarySchema, record);
};

export { confirmedPlacementCountForBranch } from "@core/modules/placements/placements.public";

export const validPendingOfferCountForBranch = async (
  client: TransactionClient,
  input: {
    branchId: bigint | null;
    excludeOfferId?: bigint | undefined;
    now: Date;
    postingId: bigint;
  }
) => {
  const { excludeOfferId } = input;

  return (
    await client.orm.public.Offer.where((x) =>
      x.application.some((a) => a.postingId.eq(input.postingId))
    )
      .where((x) => x.expiresAt.gt(input.now))
      .where({ offeredBranchId: input.branchId, status: "pending" })
      .with(
        (q) =>
          excludeOfferId !== undefined &&
          q.where((x) => x.id.neq(excludeOfferId))
      )
      .aggregate((a) => ({ total: a.count() }))
  ).total;
};

const adviserScopeScore = (assignment: {
  readonly programId: bigint | null;
  readonly sectionId: bigint | null;
  readonly yearLevel: number | null;
}) =>
  (assignment.sectionId === null ? 0 : 4) +
  (assignment.programId === null ? 0 : 2) +
  (assignment.yearLevel === null ? 0 : 1);

export const resolveAdviserIdFor = async (
  client: TransactionClient,
  enrollment: EnrollmentRecord
) => {
  const sectionMatches =
    enrollment.sectionId === null
      ? [{ sectionId: null }]
      : [{ sectionId: null }, { sectionId: enrollment.sectionId }];

  const assignmentRows = await client.orm.public.AdviserAssignment.select(
    "adviserId",
    "programId",
    "sectionId",
    "yearLevel"
  )
    .where((x) =>
      or(
        ...sectionMatches.map((match) =>
          match.sectionId === null
            ? x.sectionId.isNull()
            : x.sectionId.eq(match.sectionId)
        )
      )
    )
    .where((x) =>
      or(x.programId.isNull(), x.programId.eq(enrollment.programId))
    )
    .where((x) =>
      or(x.yearLevel.isNull(), x.yearLevel.eq(enrollment.yearLevel))
    )
    .where({ status: "active", termId: enrollment.termId })
    .orderBy((x) => x.createdAt.desc())
    .all();

  return Result.map(
    Result.all(
      assignmentRows.map((row) =>
        decodeRowResult(adviserAssignmentScopeSchema, row)
      )
    ),
    (assignments) => {
      const ordered = assignments.toSorted(
        (left, right) => adviserScopeScore(right) - adviserScopeScore(left)
      );

      return ordered[0]?.adviserId ?? null;
    }
  );
};

export const requireStudentUserId = (userId: string) => {
  const id = toBigIntId(userId);

  if (id === null) {
    throw applicationValidationError("student_record_missing");
  }

  return id;
};
