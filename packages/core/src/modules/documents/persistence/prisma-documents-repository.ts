import { randomUUID } from "node:crypto";

import { and, or } from "@catalyst-v2/db";
import type { ModelAccessor } from "@catalyst-v2/db";
import type { Contract } from "@catalyst-v2/db/generated8";
import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  documentDatabaseError,
  documentForbiddenError,
  documentNotFoundError,
  isDocumentError,
} from "@core/modules/documents/application/document-errors";
import type { DocumentDatabaseReason } from "@core/modules/documents/application/document-errors";
import type {
  CreateLibraryFileInput,
  CreateLibraryFileResult,
  DocumentUploadInput,
  DocumentsRepository,
  PrivateFile,
} from "@core/modules/documents/application/ports/documents-repository";
import type {
  DocumentType,
  ScanStatus,
} from "@core/modules/documents/domain/file-policy";
import type {
  LibraryFileKind,
  LibraryFileRow,
  LibraryWorkspaceData,
} from "@core/modules/documents/domain/library-policy";
import type { Actor } from "@core/shared/actor";
import { applicationConversationAccessFor } from "@core/shared/application-conversation";
import type {
  ApplicationConversationCompanyFacts,
  ApplicationConversationFacts,
} from "@core/shared/application-conversation";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, pipe, Predicate, Result, Schema } from "effect";

import {
  companyDocumentOwnerRowSchema,
  createdFileRowSchema,
  entitySlugRowSchema,
  expiredFileCandidateRowSchema,
  fileRecordSchema,
  idRowSchema,
  libraryCreatedFileRowSchema,
  libraryFileRowSchema,
  placementSlugRowSchema,
  profileResumeIdRowSchema,
  profileResumeRowSchema,
  profileUserIdRowSchema,
  slugRowSchema,
  storedBytesRowSchema,
  submissionVersionOwnerRowSchema,
} from "./documents-row-schemas";
import { getUploadOwner } from "./prisma-upload-owner.js";

type DocumentsRepositoryContract = typeof DocumentsRepository.Service;

const fileSelectFields = [
  "id",
  "mimeType",
  "originalFilename",
  "scanStatus",
  "sizeBytes",
  "slug",
  "storageKey",
  "uploadedById",
] as const;

interface FileRecord {
  id: bigint;
  mimeType: string;
  originalFilename: string;
  scanStatus: string;
  sizeBytes: bigint;
  slug: string;
  storageKey: string;
  uploadedById: bigint;
}

const companyDocumentTypes = {
  business_permit: "business_license",
  other: "other",
  proof_of_authority: "representative_authority",
  registration: "registration",
  tax_id: "other",
} as const satisfies Record<string, DocumentType>;

interface DerivedOwner {
  ownerId: string;
  ownerType: string;
  type: DocumentType;
}

type OwnerDerivation = (
  db: DatabaseClient,
  fileId: bigint
) => Promise<Result.Result<DerivedOwner | null, RowDecodeError>>;

const fromStudentProfile: OwnerDerivation = async (db, fileId) => {
  const profileRow = await db.orm.public.StudentProfile.where((x) =>
    x.resumeFileId.eq(fileId)
  )
    .select("userId")
    .first();

  if (profileRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(profileUserIdRowSchema, profileRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: String(decoded.success.userId),
    ownerType: "student_profile",
    type: "resume",
  } satisfies DerivedOwner);
};

const fromApplication: OwnerDerivation = async (db, fileId) => {
  const applicationRow = await db.orm.public.Application.where((x) =>
    x.resumeFileId.eq(fileId)
  )
    .select("slug")
    .first();

  if (applicationRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(slugRowSchema, applicationRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.slug,
    ownerType: "application",
    type: "resume",
  } satisfies DerivedOwner);
};

const fromCompanyDocument: OwnerDerivation = async (db, fileId) => {
  const documentRow = await db.orm.public.CompanyDocument.where((x) =>
    x.fileId.eq(fileId)
  )
    .select("documentType")
    .include("company", (r) => r.select("slug"))
    .first();

  if (documentRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(companyDocumentOwnerRowSchema, documentRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const document = decoded.success;

  return Result.succeed({
    ownerId: document.company.slug,
    ownerType: "company",
    type:
      Object.entries(companyDocumentTypes).find(
        ([key]) => key === document.documentType
      )?.[1] ?? "other",
  } satisfies DerivedOwner);
};

const fromCompanyLogo: OwnerDerivation = async (db, fileId) => {
  const companyRow = await db.orm.public.Company.where((x) =>
    x.logoFileId.eq(fileId)
  )
    .select("slug")
    .first();

  if (companyRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(slugRowSchema, companyRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.slug,
    ownerType: "company",
    type: "other",
  } satisfies DerivedOwner);
};

const fromSubmissionVersion: OwnerDerivation = async (db, fileId) => {
  const versionRow = await db.orm.public.DocumentSubmissionVersion.where((x) =>
    x.fileId.eq(fileId)
  )
    .include("submission", (submission) =>
      submission.include("placement", (placement) => placement.select("slug"))
    )
    .first();

  if (versionRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(submissionVersionOwnerRowSchema, {
    submission: {
      placement: { slug: versionRow.submission?.placement?.slug ?? "" },
    },
  });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.submission.placement.slug,
    ownerType: "placement",
    type: "other",
  } satisfies DerivedOwner);
};

const fromRequirementTemplate: OwnerDerivation = async (db, fileId) => {
  const templateRow = await db.orm.public.RequirementTemplate.where((x) =>
    x.fileId.eq(fileId)
  )
    .select("slug")
    .first();

  if (templateRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(slugRowSchema, templateRow);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.slug,
    ownerType: "requirement_template",
    type: "ojt_template",
  } satisfies DerivedOwner);
};

const fromWeeklyReport: OwnerDerivation = async (db, fileId) => {
  const reportRow = await db.orm.public.WeeklyReport.where((x) =>
    x.supportingFileId.eq(fileId)
  )
    .include("placement", (r) => r.select("slug"))
    .first();

  if (reportRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(placementSlugRowSchema, {
    placement: { slug: reportRow.placement?.slug ?? "" },
  });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.placement.slug,
    ownerType: "placement",
    type: "weekly_report",
  } satisfies DerivedOwner);
};

const fromTimeRecord: OwnerDerivation = async (db, fileId) => {
  const recordRow = await db.orm.public.TimeRecord.where((x) =>
    x.supportingEvidenceFileId.eq(fileId)
  )
    .include("placement", (r) => r.select("slug"))
    .first();

  if (recordRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(placementSlugRowSchema, {
    placement: { slug: recordRow.placement?.slug ?? "" },
  });

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed({
    ownerId: decoded.success.placement.slug,
    ownerType: "placement",
    type: "other",
  } satisfies DerivedOwner);
};

const fromOffer: OwnerDerivation = async (db, fileId) => {
  const offerRow = await db.orm.public.Offer.where((x) =>
    x.companyPdfFileId.eq(fileId)
  )
    .select("slug")
    .first();

  if (offerRow === null) {
    return Result.succeed(null);
  }

  return Result.map(decodeRowResult(slugRowSchema, offerRow), (row) => ({
    ownerId: row.slug,
    ownerType: "offer",
    type: "company_pdf",
  }));
};

const fromThreadMessageFile: OwnerDerivation = async (db, fileId) => {
  const link = await db.orm.public.ThreadMessageFile.where((x) =>
    x.fileId.eq(fileId)
  )
    .include("message", (message) =>
      message.include("thread", (thread) => thread.select("slug"))
    )
    .first();

  if (link === null) {
    return Result.succeed(null);
  }

  return Result.succeed({
    ownerId: link.message?.thread?.slug ?? "",
    ownerType: "thread_message",
    type: "other",
  } satisfies DerivedOwner);
};

const derivations: readonly OwnerDerivation[] = [
  fromStudentProfile,
  fromApplication,
  fromCompanyDocument,
  fromCompanyLogo,
  fromSubmissionVersion,
  fromRequirementTemplate,
  fromWeeklyReport,
  fromTimeRecord,
  fromOffer,
  fromThreadMessageFile,
];

type OwnerDerivationAt = (
  db: DatabaseClient,
  fileId: bigint,
  index: number
) => Promise<Result.Result<DerivedOwner | null, RowDecodeError>>;

const deriveOwnerAt: OwnerDerivationAt = async (db, fileId, index) => {
  const derive = derivations[index];

  if (derive === undefined) {
    return Result.succeed(null);
  }

  const ownerResult = await derive(db, fileId);

  if (Result.isFailure(ownerResult)) {
    return Result.fail(ownerResult.failure);
  }

  if (ownerResult.success !== null) {
    return Result.succeed(ownerResult.success);
  }

  return await deriveOwnerAt(db, fileId, index + 1);
};

const deriveOwner = async (db: DatabaseClient, file: FileRecord) => {
  const owner = await deriveOwnerAt(db, file.id, 0);

  return pipe(
    owner,
    Result.map(
      (value) =>
        value ??
        ({
          ownerId: String(file.uploadedById),
          ownerType: "unowned",
          type: "other",
        } satisfies DerivedOwner)
    )
  );
};

const toPrivateFile = (recordInput: FileRecord, owner: DerivedOwner) =>
  Result.map(decodeRowResult(fileRecordSchema, recordInput), (record) => {
    const scanStatus: ScanStatus =
      record.scanStatus === "clean" || record.scanStatus === "infected"
        ? record.scanStatus
        : "pending";

    return {
      declaredType: record.mimeType,
      fileName: record.originalFilename,
      id: record.slug,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
      scanStatus,
      sizeBytes: Number(record.sizeBytes),
      storageKey: record.storageKey,
      type: owner.type,
    } satisfies PrivateFile;
  });

interface ActorLike {
  role: string;
  userId: string;
}

const ongoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

const terminalPlacementStatuses = [
  "completed",
  "cancelled",
  "terminated",
] as const;

const threadPlacementFragment = (db: DatabaseClient) =>
  db.orm.public.Placement.fragment((placement) =>
    placement
      .select("adviserId", "programId", "sectionId", "studentId")
      .include("enrollment", (r) => r.select("termId"))
      .include("section", (r) => r.select("termId"))
  );

interface ThreadPlacement {
  adviserId: bigint | null;
  enrollment: { termId: bigint } | null;
  programId: bigint;
  section: { termId: bigint } | null;
  sectionId: bigint | null;
  studentId: bigint;
}

const placementTermIdOf = (placement: {
  enrollment: { termId: bigint } | null;
  section: { termId: bigint } | null;
}) => placement.enrollment?.termId ?? placement.section?.termId ?? null;

const adviserHasActiveAssignment = async (
  db: DatabaseClient,
  actorId: bigint,
  input: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  const { termId, sectionId } = input;

  const assignment = await db.orm.public.AdviserAssignment.where((x) =>
    and(
      x.adviserId.eq(actorId),
      x.status.eq("active"),
      x.revokedAt.eq(null),
      or(x.programId.eq(input.programId), x.programId.eq(null))
    )
  )
    .with((q) => termId !== null && q.where((x) => x.termId.eq(termId)))
    .with(
      (q) =>
        sectionId !== null &&
        q.where((x) => or(x.sectionId.eq(sectionId), x.sectionId.eq(null)))
    )
    .select("id")
    .first();

  return assignment !== null;
};

const adviserAssignedToPlacement = async (
  db: DatabaseClient,
  actorId: bigint,
  placement: ThreadPlacement
) => {
  if (placement.adviserId !== actorId) {
    return false;
  }

  return await adviserHasActiveAssignment(db, actorId, {
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placementTermIdOf(placement),
  });
};

const studentEnrollmentForRequirements = async (
  db: DatabaseClient,
  studentId: bigint
) => {
  const placement = await db.orm.public.Placement.where((x) =>
    and(
      x.status.in([...ongoingPlacementStatuses, ...terminalPlacementStatuses]),
      x.studentId.eq(studentId)
    )
  )
    .include("enrollment", (r) =>
      r.select("programId", "sectionId", "termId", "yearLevel")
    )
    .orderBy((x) => x.confirmedAt.desc())
    .first();

  if (placement?.enrollment) {
    return placement.enrollment;
  }

  const enrolled = await db.orm.public.Enrollment.where((x) =>
    and(x.status.eq("enrolled"), x.studentId.eq(studentId))
  )
    .select("programId", "sectionId", "termId", "yearLevel")
    .orderBy([(x) => x.enrolledAt.desc(), (x) => x.id.desc()])
    .first();

  if (enrolled !== null) {
    return enrolled;
  }

  return await db.orm.public.Enrollment.where({ studentId })
    .select("programId", "sectionId", "termId", "yearLevel")
    .orderBy([(x) => x.enrolledAt.desc(), (x) => x.id.desc()])
    .first();
};

const requirementAppliesToEnrollment = (
  requirement: {
    scopeProgramId: bigint | null;
    scopeSectionId: bigint | null;
    scopeTermId: bigint | null;
    scopeYearLevel: number | null;
  },
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) => {
  if (
    requirement.scopeTermId !== null &&
    requirement.scopeTermId !== enrollment.termId
  ) {
    return false;
  }

  if (
    requirement.scopeProgramId !== null &&
    requirement.scopeProgramId !== enrollment.programId
  ) {
    return false;
  }

  if (
    requirement.scopeYearLevel !== null &&
    requirement.scopeYearLevel !== enrollment.yearLevel
  ) {
    return false;
  }

  if (enrollment.sectionId === null) {
    return requirement.scopeSectionId === null;
  }

  return (
    requirement.scopeSectionId === null ||
    requirement.scopeSectionId === enrollment.sectionId
  );
};

const requirementAppliesToAssignment = (
  requirement: {
    scopeProgramId: bigint | null;
    scopeSectionId: bigint | null;
    scopeTermId: bigint | null;
    scopeYearLevel: number | null;
  },
  assignment: {
    programId: bigint | null;
    section: { programId: bigint } | null;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number | null;
  }
) => {
  const programId =
    assignment.programId ?? assignment.section?.programId ?? null;

  if (
    requirement.scopeProgramId !== null &&
    programId !== requirement.scopeProgramId
  ) {
    return false;
  }

  if (
    requirement.scopeTermId !== null &&
    assignment.termId !== requirement.scopeTermId
  ) {
    return false;
  }

  if (
    requirement.scopeSectionId !== null &&
    assignment.sectionId !== null &&
    assignment.sectionId !== requirement.scopeSectionId
  ) {
    return false;
  }

  return !(
    requirement.scopeYearLevel !== null &&
    assignment.yearLevel !== null &&
    assignment.yearLevel !== requirement.scopeYearLevel
  );
};

const requirementTemplateAllows = async (
  db: DatabaseClient,
  actor: ActorLike,
  actorId: bigint,
  templateSlug: string
) => {
  const template = await db.orm.public.RequirementTemplate.where({
    slug: templateSlug,
  })
    .select("id")
    .include("requirement", (r) =>
      r.select(
        "isCurrent",
        "scopeProgramId",
        "scopeSectionId",
        "scopeTermId",
        "scopeYearLevel",
        "status"
      )
    )
    .first();

  if (template === null) {
    return false;
  }

  const { requirement } = template;

  if (
    requirement === null ||
    !requirement.isCurrent ||
    requirement.status !== "active"
  ) {
    return false;
  }

  if (actor.role === "student") {
    const enrollment = await studentEnrollmentForRequirements(db, actorId);

    if (
      enrollment !== null &&
      requirementAppliesToEnrollment(requirement, enrollment)
    ) {
      return true;
    }

    const assigned = await db.orm.public.DocumentSubmission.where((x) =>
      and(x.requirementTemplateId.eq(template.id), x.studentId.eq(actorId))
    )
      .select("id")
      .first();

    return assigned !== null;
  }

  if (actor.role === "adviser") {
    const assignments = await db.orm.public.AdviserAssignment.where((x) =>
      and(x.adviserId.eq(actorId), x.revokedAt.eq(null), x.status.eq("active"))
    )
      .select("programId", "sectionId", "termId", "yearLevel")
      .include("section", (r) => r.select("programId"))
      .all();

    return assignments.some((assignment) =>
      requirementAppliesToAssignment(requirement, assignment)
    );
  }

  return false;
};

const activeThreadUser = async (db: DatabaseClient, actorId: bigint) =>
  (await db.orm.public.User.where((x) =>
    and(
      x.archivedAt.eq(null),
      x.banned.eq(false),
      x.id.eq(actorId),
      x.status.eq("active")
    )
  )
    .select("id")
    .first()) !== null;

const studentOrPlacementAdviserAllows = async (
  db: DatabaseClient,
  actor: ActorLike,
  actorId: bigint,
  studentId: bigint,
  placement: ThreadPlacement | null
) => {
  if (actor.role === "student") {
    return studentId === actorId || placement?.studentId === actorId;
  }

  if (actor.role === "adviser") {
    return (
      placement !== null &&
      (await adviserAssignedToPlacement(db, actorId, placement))
    );
  }

  return false;
};

const announcementEnrollmentMatches = (
  record: {
    programId: bigint | null;
    scopeType: string;
    sectionId: bigint | null;
    termId: bigint | null;
    yearLevel: number | null;
  },
  enrollment: {
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint;
    yearLevel: number;
  }
) => {
  if (record.scopeType === "system_wide") {
    return true;
  }

  if (record.scopeType === "term") {
    return record.termId === enrollment.termId;
  }

  if (record.scopeType === "section") {
    return (
      record.sectionId !== null && record.sectionId === enrollment.sectionId
    );
  }

  if (record.scopeType === "year_level") {
    return (
      record.programId === enrollment.programId &&
      record.yearLevel === enrollment.yearLevel &&
      (record.termId === null || record.termId === enrollment.termId)
    );
  }

  return (
    record.programId === enrollment.programId &&
    (record.termId === null || record.termId === enrollment.termId)
  );
};

type ThreadSubjectAuthorizer = (
  db: DatabaseClient,
  actor: ActorLike,
  actorId: bigint,
  subjectId: bigint
) => Promise<boolean>;

const threadSubjectAuthorizers = {
  account_correction: async (db, actor, actorId, subjectId) => {
    const request = await db.orm.public.AccountCorrectionRequest.where({
      id: subjectId,
    })
      .select("requesterId", "targetUserId")
      .first();

    if (request === null) {
      return false;
    }

    if (actor.role === "company_representative") {
      const companies = await accessibleCompanyIdsFor(db, actorId);

      if (companies.length === 0) {
        return false;
      }
    }

    return request.requesterId === actorId || request.targetUserId === actorId;
  },

  announcement: async (db, actor, actorId, subjectId) => {
    const announcement = await db.orm.public.Announcement.where({
      id: subjectId,
    })
      .select(
        "archivedAt",
        "audienceResolved",
        "authorId",
        "programId",
        "publishAt",
        "scopeType",
        "sectionId",
        "status",
        "termId",
        "yearLevel"
      )
      .include("author", (r) =>
        r.select("archivedAt", "banned", "role", "status")
      )
      .include("announcementReceipts", (r) =>
        r.where((x) => x.userId.eq(actorId)).select("id")
      )
      .first();

    if (
      announcement === null ||
      announcement.author === null ||
      announcement.author.role !== "adviser" ||
      announcement.author.status !== "active" ||
      announcement.author.archivedAt !== null ||
      announcement.author.banned ||
      announcement.programId === null ||
      announcement.termId === null
    ) {
      return false;
    }

    const available =
      (announcement.status === "published" ||
        announcement.status === "archived") &&
      announcement.publishAt.getTime() <= Date.now();

    if (!available) {
      return false;
    }

    const { programId, termId } = announcement;

    const authorAssigned = await db.orm.public.AdviserAssignment.where((x) =>
      and(
        x.adviserId.eq(announcement.authorId),
        x.programId.eq(programId),
        x.revokedAt.eq(null),
        x.sectionId.eq(null),
        x.status.eq("active"),
        x.termId.eq(termId),
        x.yearLevel.eq(null)
      )
    )
      .select("id")
      .first();

    if (authorAssigned === null) {
      return false;
    }

    if (actor.role === "adviser") {
      return announcement.authorId === actorId;
    }

    if (actor.role !== "student") {
      return false;
    }

    if (
      announcement.audienceResolved &&
      announcement.announcementReceipts.length === 0
    ) {
      return false;
    }

    const enrollments = await db.orm.public.Enrollment.where({
      studentId: actorId,
    })
      .select("programId", "sectionId", "termId", "yearLevel")
      .all();

    return enrollments.some((enrollment) =>
      announcementEnrollmentMatches(announcement, enrollment)
    );
  },

  company_complaint: async (db, actor, actorId, subjectId) => {
    const complaint = await db.orm.public.CompanyComplaint.where({
      id: subjectId,
    })
      .select("companyId", "complainantId")
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (complaint === null) {
      return false;
    }

    if (actor.role === "student") {
      return complaint.complainantId === actorId;
    }

    if (actor.role === "company_representative") {
      const companies = await accessibleCompanyIdsFor(db, actorId);

      return (
        complaint.complainantId === actorId &&
        companies.some((company) => company.id === complaint.companyId)
      );
    }

    if (actor.role === "adviser" && complaint.placement !== null) {
      return await adviserAssignedToPlacement(db, actorId, complaint.placement);
    }

    return false;
  },

  document_submission: async (db, actor, actorId, subjectId) => {
    const submission = await db.orm.public.DocumentSubmission.where({
      id: subjectId,
    })
      .select("studentId")
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (submission === null) {
      return false;
    }

    return await studentOrPlacementAdviserAllows(
      db,
      actor,
      actorId,
      submission.studentId,
      submission.placement
    );
  },

  external_placement_request: async (db, actor, actorId, subjectId) => {
    const request = await db.orm.public.ExternalPlacementRequest.where({
      id: subjectId,
    })
      .select("reviewedByAdviserId", "studentId")
      .include("enrollment", (r) =>
        r.select("programId", "sectionId", "termId", "yearLevel")
      )
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (request === null) {
      return false;
    }

    if (actor.role === "student") {
      return request.studentId === actorId;
    }

    if (actor.role !== "adviser") {
      return false;
    }

    if (request.placement !== null) {
      return await adviserAssignedToPlacement(db, actorId, request.placement);
    }

    if (
      request.reviewedByAdviserId !== actorId ||
      request.enrollment === null
    ) {
      return false;
    }

    return await adviserHasActiveAssignment(db, actorId, {
      programId: request.enrollment.programId,
      sectionId: request.enrollment.sectionId,
      termId: request.enrollment.termId,
    });
  },

  placement_request: async (db, actor, actorId, subjectId) => {
    const request = await db.orm.public.PlacementChangeRequest.where({
      id: subjectId,
    })
      .select("requestedById")
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (request === null || request.placement === null) {
      return false;
    }

    if (actor.role === "student") {
      return (
        request.placement.studentId === actorId ||
        request.requestedById === actorId
      );
    }

    if (actor.role === "adviser") {
      return await adviserAssignedToPlacement(db, actorId, request.placement);
    }

    return false;
  },

  time_record: async (db, actor, actorId, subjectId) => {
    const record = await db.orm.public.TimeRecord.where({ id: subjectId })
      .select("studentId")
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (record === null) {
      return false;
    }

    return await studentOrPlacementAdviserAllows(
      db,
      actor,
      actorId,
      record.studentId,
      record.placement
    );
  },

  weekly_report: async (db, actor, actorId, subjectId) => {
    const report = await db.orm.public.WeeklyReport.where({ id: subjectId })
      .select("studentId")
      .include("placement", (r) => r.with(threadPlacementFragment(db)))
      .first();

    if (report === null) {
      return false;
    }

    return await studentOrPlacementAdviserAllows(
      db,
      actor,
      actorId,
      report.studentId,
      report.placement
    );
  },
} satisfies Record<string, ThreadSubjectAuthorizer>;

type ThreadSubjectAuthorizerKey = keyof typeof threadSubjectAuthorizers;

const isThreadSubjectAuthorizerKey = (
  value: string
): value is ThreadSubjectAuthorizerKey =>
  Object.hasOwn(threadSubjectAuthorizers, value);

const studentAllows = async (
  db: DatabaseClient,
  actorId: bigint,
  owner: DerivedOwner
) => {
  if (owner.ownerType === "student_profile") {
    return owner.ownerId === String(actorId);
  }

  if (owner.ownerType === "placement") {
    const placement = await db.orm.public.Placement.where((x) =>
      and(x.slug.eq(owner.ownerId), x.studentId.eq(actorId))
    )
      .select("id")
      .first();

    return placement !== null;
  }

  if (owner.ownerType === "offer") {
    const offer = await db.orm.public.Offer.where((x) =>
      and(
        x.application.some((r) => r.studentId.eq(actorId)),
        x.slug.eq(owner.ownerId)
      )
    )
      .select("id")
      .first();

    return offer !== null;
  }

  if (owner.ownerType === "requirement_template") {
    return await requirementTemplateAllows(
      db,
      { role: "student", userId: String(actorId) },
      actorId,
      owner.ownerId
    );
  }

  if (owner.ownerType === "unowned") {
    return owner.ownerId === String(actorId);
  }

  return false;
};

const adviserAllows = async (
  db: DatabaseClient,
  actorId: bigint,
  owner: DerivedOwner
) => {
  if (owner.ownerType === "placement") {
    const placement = await db.orm.public.Placement.where((x) =>
      x.slug.eq(owner.ownerId)
    )
      .select("adviserId", "programId", "sectionId", "studentId")
      .include("enrollment", (r) => r.select("termId"))
      .include("section", (r) => r.select("termId"))
      .first();

    return (
      placement !== null &&
      (await adviserAssignedToPlacement(db, actorId, placement))
    );
  }

  if (owner.ownerType === "requirement_template") {
    return await requirementTemplateAllows(
      db,
      { role: "adviser", userId: String(actorId) },
      actorId,
      owner.ownerId
    );
  }

  return false;
};

const revokedApplicationStatuses = ["rejected", "withdrawn", "closed"] as const;

const isJsonRecord = (value: Schema.Json): value is Schema.JsonObject =>
  Schema.is(Schema.JsonObject)(value);

const snapshotDocumentIds = (value: Schema.Json) => {
  if (!isJsonRecord(value)) {
    return [];
  }

  const { entries } = value;

  if (!Schema.is(Schema.Array(Schema.Json))(entries)) {
    return [];
  }

  return entries.flatMap((entry) => {
    if (!isJsonRecord(entry)) {
      return [];
    }

    const { documentId } = entry;

    return Predicate.isString(documentId) ? [documentId] : [];
  });
};

const accessibleCompanyIdsFor = async (db: DatabaseClient, actorId: bigint) => {
  const companies = await db.orm.public.Company.where((x) =>
    and(
      x.companyRepresentatives.some((r) =>
        and(
          r.isAuthorizedRepresentative.eq(true),
          r.status.eq("active"),
          r.userId.eq(actorId)
        )
      ),
      or(
        x.employerUserId.eq(actorId),
        x.employerClaims.some((r) =>
          and(r.claimantId.eq(actorId), r.status.eq("approved"))
        )
      )
    )
  )
    .select("id", "slug")
    .all();

  return companies;
};

const employerAllows = async (
  db: DatabaseClient,
  actorId: bigint,
  owner: DerivedOwner,
  file: FileRecord
) => {
  const companies = await accessibleCompanyIdsFor(db, actorId);

  if (companies.length === 0) {
    return false;
  }

  if (
    owner.ownerType === "company" &&
    companies.some((company) => company.slug === owner.ownerId)
  ) {
    if (owner.type === "representative_authority") {
      return file.uploadedById === actorId;
    }

    return true;
  }

  const companyIds = companies.map((company) => company.id);

  if (owner.ownerType === "offer") {
    const offer = await db.orm.public.Offer.where((x) =>
      and(
        x.application.some((r) =>
          and(
            r.posting.some((p) => p.companyId.in(companyIds)),
            r.status.notIn([...revokedApplicationStatuses])
          )
        ),
        x.reissuedOffers.none(),
        x.slug.eq(owner.ownerId),
        x.status.neq("withdrawn")
      )
    )
      .select("id")
      .first();

    return offer !== null;
  }

  const applications = await db.orm.public.Application.where((x) =>
    and(
      x.posting.some((r) => r.companyId.in(companyIds)),
      x.status.notIn([...revokedApplicationStatuses])
    )
  )
    .select("documentsSnapshot", "endorsementFileId", "resumeFileId", "slug")
    .all();

  return applications.some(
    (application) =>
      application.resumeFileId === file.id ||
      application.endorsementFileId === file.id ||
      snapshotDocumentIds(application.documentsSnapshot).includes(file.slug)
  );
};

const conversationUserSelectFields = [
  "archivedAt",
  "banned",
  "id",
  "status",
] as const;

const activeConversationUser = (
  user: {
    archivedAt: Date | null;
    banned: boolean;
    id: bigint;
    status: string;
  } | null
) =>
  user !== null &&
  user.status === "active" &&
  user.archivedAt === null &&
  !user.banned;

const applicationThreadAllows = async (
  db: DatabaseClient,
  actor: ActorLike,
  subjectId: bigint
) => {
  const application = await db.orm.public.Application.where((x) =>
    x.id.eq(subjectId)
  )
    .select("status", "studentId")
    .include("posting", (posting) =>
      posting.select("takedownStatus").include("company", (company) =>
        company
          .select("archivedAt", "employerUserId", "status", "vacantAt")
          .include("companyRepresentatives", (representatives) =>
            representatives
              .where((x) =>
                and(
                  x.isAuthorizedRepresentative.eq(true),
                  x.status.eq("active"),
                  x.userId.neq(null)
                )
              )
              .include("user", (representativeUser) =>
                representativeUser.select(...conversationUserSelectFields)
              )
          )
          .include("employerClaims", (claims) =>
            claims
              .where((x) => x.status.eq("approved"))
              .include("claimant", (claimant) =>
                claimant.select(...conversationUserSelectFields)
              )
          )
          .include("employerUser", (employerUser) =>
            employerUser.select(...conversationUserSelectFields)
          )
      )
    )
    .first();

  if (application === null) {
    return false;
  }

  const { company } = application.posting ?? {};

  if (company === undefined || company === null) {
    return false;
  }

  const employerUser =
    company.employerUser !== null &&
    activeConversationUser(company.employerUser)
      ? company.employerUser
      : null;

  const activeRepresentatives = company.companyRepresentatives.flatMap((row) =>
    row.user !== null && activeConversationUser(row.user) ? [row.user] : []
  );

  const approvedClaimants = company.employerClaims.flatMap((row) =>
    row.claimant !== null && activeConversationUser(row.claimant)
      ? [row.claimant]
      : []
  );

  const companyFacts: ApplicationConversationCompanyFacts = {
    archivedAt: company.archivedAt,
    employerUserId: employerUser === null ? null : String(employerUser.id),
    status: company.status,
    vacantAt: company.vacantAt,
  };

  const facts: ApplicationConversationFacts = {
    activeRepresentativeUserIds: activeRepresentatives.map((user) =>
      String(user.id)
    ),
    approvedClaimantUserIds: approvedClaimants.map((user) => String(user.id)),
    company: companyFacts,
    status: application.status,
    studentId: String(application.studentId),
    takedownStatus: application.posting?.takedownStatus ?? null,
  };

  const access = applicationConversationAccessFor({
    actor: { role: actor.role, userId: actor.userId },
    facts,
  });

  if (!access.authorized) {
    return false;
  }

  if (actor.role !== "company_representative") {
    return true;
  }

  const activeAuthorizedRepresentative =
    facts.activeRepresentativeUserIds.includes(actor.userId);

  const activeMembership =
    facts.company.employerUserId === actor.userId ||
    facts.approvedClaimantUserIds.includes(actor.userId);

  return activeAuthorizedRepresentative && activeMembership;
};

const threadMessageAllows = async (
  db: DatabaseClient,
  actor: ActorLike,
  file: FileRecord,
  threadSlug: string
) => {
  if (file.scanStatus === "infected") {
    return false;
  }

  const actorId = toBigIntId(actor.userId);

  if (actorId === null) {
    return false;
  }

  const thread = await db.orm.public.CommunicationThread.where({
    slug: threadSlug,
  })
    .select("id", "subjectId", "subjectType")
    .first();

  if (thread === null || !(await activeThreadUser(db, actorId))) {
    return false;
  }

  if (thread.subjectType === "internship_application") {
    return await applicationThreadAllows(db, actor, thread.subjectId);
  }

  if (!isThreadSubjectAuthorizerKey(thread.subjectType)) {
    return false;
  }

  return await threadSubjectAuthorizers[thread.subjectType](
    db,
    actor,
    actorId,
    thread.subjectId
  );
};

const isAllowed = async (
  db: DatabaseClient,
  actor: ActorLike,
  owner: DerivedOwner,
  file: FileRecord
) => {
  const actorId = toBigIntId(actor.userId);

  if (actorId === null) {
    return false;
  }

  if (actor.role === "student") {
    return await studentAllows(db, actorId, owner);
  }

  if (actor.role === "adviser") {
    return await adviserAllows(db, actorId, owner);
  }

  if (actor.role === "company_representative") {
    return await employerAllows(db, actorId, owner, file);
  }

  return false;
};

const notFoundError = (reason: "student_record") =>
  documentNotFoundError(reason);

const asDocumentError = (cause: unknown, reason: DocumentDatabaseReason) =>
  isDocumentError(cause) ? cause : documentDatabaseError(reason, cause);

const decode = <A>(
  reason: DocumentDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asDocumentError(cause, reason));

const dbResultCall = <A>(
  reason: DocumentDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asDocumentError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

const libraryScanStatus = (status: string) => {
  if (status === "clean") {
    return "clean";
  }

  if (status === "infected") {
    return "infected";
  }

  return "pending";
};

const toLibraryFile = (
  rowInput: {
    createdAt: Date;
    mimeType: string;
    originalFilename: string;
    scanStatus: string;
    sizeBytes: bigint;
    slug: string;
  },
  kind: LibraryFileKind
) =>
  Result.map(
    decodeRowResult(libraryFileRowSchema, rowInput),
    (row) =>
      ({
        createdAt: row.createdAt.toISOString(),
        fileName: row.originalFilename,
        id: row.slug,
        kind,
        mimeType: row.mimeType,
        scanStatus: libraryScanStatus(row.scanStatus),
        sizeBytes: Number(row.sizeBytes),
      }) satisfies LibraryFileRow
  );

const libraryFileSelectFields = [
  "createdAt",
  "mimeType",
  "originalFilename",
  "scanStatus",
  "sizeBytes",
  "slug",
] as const;

const libraryDocumentTypes = (kind: LibraryFileKind) =>
  kind === "supporting" || kind === "previous_resume" ? "other" : "resume";

const emptyLibrary = () =>
  ({
    currentResume: null,
    previousResumes: [],
    supporting: [],
  }) satisfies LibraryWorkspaceData;

const auditEntitySlugs = async (
  db: DatabaseClient,
  userId: bigint,
  actions: readonly string[]
) => {
  const rows = await db.orm.public.AuditLog.where((x) =>
    and(
      x.action.in([...actions]),
      x.actorId.eq(userId),
      x.entityType.eq("file")
    )
  )
    .select("entitySlug")
    .all();

  return Result.all(
    rows.map((row) => decodeRowResult(entitySlugRowSchema, row))
  );
};

const libraryPreviousFiles = async (
  db: DatabaseClient,
  userId: bigint,
  previousSlugs: ReadonlySet<string>,
  photoSlugs: ReadonlySet<string>
) => {
  if (previousSlugs.size === 0) {
    return Result.succeed([]);
  }

  const rows = await db.orm.public.File.where((x) =>
    and(
      x.uploadedById.eq(userId),
      x.visibility.eq("private"),
      x.slug.in([...previousSlugs]),
      ...(photoSlugs.size > 0 ? [x.slug.notIn([...photoSlugs])] : [])
    )
  )
    .select(...libraryFileSelectFields)
    .orderBy([(x) => x.createdAt.desc()])
    .all();

  return Result.all(
    rows.map((row) => decodeRowResult(libraryFileRowSchema, row))
  );
};

const librarySupportingFiles = async (
  db: DatabaseClient,
  userId: bigint,
  excludedSlugs: readonly string[]
) => {
  const rows = await db.orm.public.File.where((x) =>
    and(
      unreferencedFile(x),
      x.pefEvent.none(),
      x.uploadedById.eq(userId),
      x.visibility.eq("private"),
      ...(excludedSlugs.length > 0 ? [x.slug.notIn([...excludedSlugs])] : [])
    )
  )
    .select(...libraryFileSelectFields)
    .orderBy([(x) => x.createdAt.desc()])
    .all();

  return Result.all(
    rows.map((row) => decodeRowResult(libraryFileRowSchema, row))
  );
};

const unreferencedFile = (x: ModelAccessor<Contract, "File", "public">) =>
  and(
    x.accountCorrectionRequests.none(),
    x.announcementFiles.none(),
    x.applications.none(),
    x.companies.none(),
    x.companyChangeRequests.none(),
    x.companyDocuments.none(),
    x.documentSubmissionVersions.none(),
    x.narrativeDraft.none(),
    x.employerClaims.none(),
    x.externalPlacementRequests.none(),
    x.offerCompanyPdfs.none(),
    x.requirementTemplates.none(),
    x.studentProfiles.none(),
    x.threadMessageFiles.none(),
    x.timeRecords.none(),
    x.weeklyReports.none()
  );

const expiredUnreferencedWhere =
  (now: Date) => (x: ModelAccessor<Contract, "File", "public">) =>
    and(unreferencedFile(x), x.retentionExpiresAt.lte(now));

interface ResumeState {
  profile: {
    id: bigint;
    resumeFile: {
      createdAt: Date;
      mimeType: string;
      originalFilename: string;
      scanStatus: string;
      sizeBytes: bigint;
      slug: string;
    } | null;
  } | null;
  replacedResume: LibraryFileRow | null;
}

interface AccessResult {
  allowed: boolean;
  file: PrivateFile | null;
  scope: string;
}

const resolveRecordAccess = async (
  db: DatabaseClient,
  actor: Actor,
  record: FileRecord
) => {
  const ownerResult = await deriveOwner(db, record);

  if (Result.isFailure(ownerResult)) {
    return Result.fail(ownerResult.failure);
  }

  const owner = ownerResult.success;
  const actorId = toBigIntId(actor.userId);

  const ownStudentUpload =
    actor.role === "student" &&
    actorId !== null &&
    record.uploadedById === actorId;

  const allowed =
    owner.ownerType === "thread_message"
      ? await threadMessageAllows(db, actor, record, owner.ownerId)
      : ownStudentUpload || (await isAllowed(db, actor, owner, record));

  return pipe(
    toPrivateFile(record, owner),
    Result.map(
      (value) =>
        ({
          allowed,
          file: value,
          scope: owner.ownerType,
        }) satisfies AccessResult
    )
  );
};

const libraryStudentFor = async (db: DatabaseClient, actorId: string) => {
  const userId = toBigIntId(actorId);

  if (userId === null) {
    throw notFoundError("student_record");
  }

  const user = await db.orm.public.User.where((x) =>
    and(x.archivedAt.eq(null), x.id.eq(userId), x.role.eq("student"))
  )
    .select("id")
    .first();

  if (user === null) {
    throw notFoundError("student_record");
  }

  return decodeRowResult(idRowSchema, user);
};

const libraryResumeState: (
  db: DatabaseClient,
  input: CreateLibraryFileInput,
  userId: bigint
) => Promise<Result.Result<ResumeState, RowDecodeError>> = async (
  db,
  input,
  userId
) => {
  if (input.kind !== "resume") {
    return Result.succeed({
      profile: null,
      replacedResume: null,
    } satisfies ResumeState);
  }

  const profileRow = await db.orm.public.StudentProfile.where((x) =>
    x.userId.eq(userId)
  )
    .select("id")
    .include("resumeFile", (r) => r.select(...libraryFileSelectFields))
    .first();

  const profileResult =
    profileRow === null
      ? Result.succeed(null)
      : decodeRowResult(profileResumeIdRowSchema, profileRow);

  if (Result.isFailure(profileResult)) {
    return Result.fail(profileResult.failure);
  }

  const profile = profileResult.success;

  if (profile === null) {
    throw notFoundError("student_record");
  }

  if (profile.resumeFile === null) {
    return Result.succeed({
      profile,
      replacedResume: null,
    } satisfies ResumeState);
  }

  return pipe(
    toLibraryFile(profile.resumeFile, "previous_resume"),
    Result.map(
      (value) =>
        ({
          profile,
          replacedResume: value,
        }) satisfies ResumeState
    )
  );
};

const loadLibraryWorkspace = async (db: DatabaseClient, actorId: string) => {
  const userId = toBigIntId(actorId);

  if (userId === null) {
    return Result.succeed(emptyLibrary());
  }

  const profileRow = await db.orm.public.StudentProfile.where((x) =>
    x.userId.eq(userId)
  )
    .include("resumeFile", (r) => r.select(...libraryFileSelectFields))
    .first();

  if (profileRow === null) {
    return Result.succeed(emptyLibrary());
  }

  const profileResult = decodeRowResult(profileResumeRowSchema, profileRow);

  if (Result.isFailure(profileResult)) {
    return Result.fail(profileResult.failure);
  }

  const profile = profileResult.success;

  const photoLogsResult = await auditEntitySlugs(db, userId, [
    "profile.photo.update",
    "profile.photo.remove",
  ]);

  const replacementsResult = await auditEntitySlugs(db, userId, [
    "document.library_replace",
  ]);

  const logs = Result.all({
    photoLogs: photoLogsResult,
    replacements: replacementsResult,
  });

  if (Result.isFailure(logs)) {
    return Result.fail(logs.failure);
  }

  const photoSlugs = new Set(
    logs.success.photoLogs.flatMap((row) =>
      row.entitySlug === null ? [] : [row.entitySlug]
    )
  );

  const previousSlugs = new Set(
    logs.success.replacements.flatMap((row) =>
      row.entitySlug === null ? [] : [row.entitySlug]
    )
  );

  const excludedSlugs = [...new Set([...photoSlugs, ...previousSlugs])];

  const previousFilesResult = await libraryPreviousFiles(
    db,
    userId,
    previousSlugs,
    photoSlugs
  );

  const supportingFilesResult = await librarySupportingFiles(
    db,
    userId,
    excludedSlugs
  );

  const files = Result.all({
    previousFiles: previousFilesResult,
    supportingFiles: supportingFilesResult,
  });

  if (Result.isFailure(files)) {
    return Result.fail(files.failure);
  }

  const previousResumes = Result.all(
    files.success.previousFiles.map((file) =>
      toLibraryFile(file, "previous_resume")
    )
  );

  const supporting = Result.all(
    files.success.supportingFiles.map((file) =>
      toLibraryFile(file, "supporting")
    )
  );

  const currentResume =
    profile.resumeFile === null
      ? Result.succeed(null)
      : toLibraryFile(profile.resumeFile, "resume");

  const workspace = Result.all({
    currentResume,
    previousResumes,
    supporting,
  });

  return pipe(
    workspace,
    Result.map(
      (value) =>
        ({
          currentResume: value.currentResume,
          previousResumes: value.previousResumes,
          supporting: value.supporting,
        }) satisfies LibraryWorkspaceData
    )
  );
};

const createLibraryFileInRepository = async (
  db: DatabaseClient,
  input: CreateLibraryFileInput
) => {
  const userResult = await libraryStudentFor(db, input.actorId);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const decodedUser = userResult.success;

  const stateResult = await libraryResumeState(db, input, decodedUser.id);

  if (Result.isFailure(stateResult)) {
    return Result.fail(stateResult.failure);
  }

  const { profile, replacedResume } = stateResult.success;

  const createdResult = decodeRowResult(
    libraryCreatedFileRowSchema,
    await db.orm.public.File.select(
      "createdAt",
      "id",
      "mimeType",
      "originalFilename",
      "scanStatus",
      "sizeBytes",
      "slug"
    ).create({
      mimeType: input.mimeType,
      originalFilename: input.fileName,
      scanStatus: "pending",
      sizeBytes: BigInt(input.sizeBytes),
      slug: randomUUID(),
      storageKey: input.storageKey,
      uploadedById: decodedUser.id,
      visibility: "private",
    })
  );

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  if (input.kind === "resume" && profile !== null) {
    await db.orm.public.StudentProfile.where((x) =>
      x.id.eq(profile.id)
    ).updateFirst({ resumeFileId: created.id });
  }

  const auditEvents: AuditInput[] = [];

  if (replacedResume !== null) {
    auditEvents.push({
      action: "document.library_replace",
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: {
        fileName: input.fileName,
        previousFileName: replacedResume.fileName,
      },
      outcome: "done",
      targetId: replacedResume.id,
      targetType: "file",
    });
  }

  auditEvents.push({
    action: "document.library_upload",
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: {
      fileName: input.fileName,
      kind: input.kind,
      type: libraryDocumentTypes(input.kind),
    },
    outcome: "done",
    targetId: created.slug,
    targetType: "file",
  });

  const file = toLibraryFile(created, input.kind);

  return pipe(
    file,
    Result.map(
      (value) =>
        ({
          auditEvents,
          file: value,
          replacedResume,
        }) satisfies CreateLibraryFileResult
    )
  );
};

const companyIdentityWhere = (value: string) => {
  const id = toBigIntId(value);

  return (x: ModelAccessor<Contract, "Company", "public">) =>
    id === null ? x.slug.eq(value) : or(x.slug.eq(value), x.id.eq(id));
};

const createDocumentsRepositoryFor = (db: DatabaseClient) =>
  ({
    canUploadCompanyLogo: (input) =>
      dbResultCall("check_upload_scope", async () => {
        const actorId = toBigIntId(input.actor.userId);

        if (
          actorId === null ||
          input.actor.role !== "company_representative" ||
          input.actor.scopeType !== "company" ||
          input.actor.scopeId === null ||
          input.actor.scopeId.length === 0
        ) {
          return Result.succeed(false);
        }

        const company = await db.orm.public.Company.where((x) =>
          and(
            companyIdentityWhere(input.companyId)(x),
            x.archivedAt.eq(null),
            x.companyRepresentatives.some((r) =>
              and(
                r.isAuthorizedRepresentative.eq(true),
                r.status.eq("active"),
                r.userId.eq(actorId)
              )
            ),
            or(
              x.employerUserId.eq(actorId),
              x.employerClaims.some((r) =>
                and(r.claimantId.eq(actorId), r.status.eq("approved"))
              )
            )
          )
        )
          .select("id", "slug")
          .first();

        return Result.succeed(
          company !== null &&
            (company.slug === input.actor.scopeId ||
              String(company.id) === input.actor.scopeId)
        );
      }),

    createCompanyLogoFile: (input) =>
      dbResultCall("record_file", async () => {
        const actorId = toBigIntId(input.actorId) ?? 0n;

        const companyId = toBigIntId(input.companyId);

        const company = await db.orm.public.Company.where((x) =>
          and(
            x.archivedAt.eq(null),
            companyId === null
              ? x.slug.eq(input.companyId)
              : or(x.slug.eq(input.companyId), x.id.eq(companyId))
          )
        )
          .select("id")
          .first();

        if (company === null) {
          throw documentForbiddenError("upload_scope");
        }

        const row = await db.orm.public.File.select("id", "slug").create({
          mimeType: input.mimeType,
          originalFilename: input.fileName,
          scanStatus: "clean",
          sizeBytes: BigInt(input.sizeBytes),
          slug: randomUUID(),
          storageKey: input.storageKey,
          uploadedById: actorId,
          visibility: "public",
        });

        await db.orm.public.Company.where({ id: company.id }).updateFirst({
          logoFileId: row.id,
        });

        return Result.succeed({ id: String(row.id), slug: row.slug });
      }),

    createDocument: (input: DocumentUploadInput) =>
      dbResultCall("record_file", async () => {
        const ownerResult = await getUploadOwner(db, input);

        if (Result.isFailure(ownerResult)) {
          return Result.fail(ownerResult.failure);
        }

        if (ownerResult.success !== input.ownerId) {
          throw documentForbiddenError("upload_scope");
        }

        const uploadedById = toBigIntId(input.actor.userId);

        if (uploadedById === null) {
          throw documentForbiddenError("upload_scope");
        }

        const createdResult = decodeRowResult(
          createdFileRowSchema,
          await db.orm.public.File.select("scanStatus", "slug").create({
            mimeType: input.detectedType ?? input.declaredType,
            originalFilename: input.fileName,
            scanStatus: input.scanStatus ?? "pending",
            sizeBytes: BigInt(input.sizeBytes),
            slug: randomUUID(),
            storageKey: input.storageKey,
            uploadedById,
          })
        );

        if (Result.isFailure(createdResult)) {
          return Result.fail(createdResult.failure);
        }

        const created = createdResult.success;

        return Result.succeed({
          auditEvents: [
            {
              action: "document.upload",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { sizeBytes: input.sizeBytes, type: input.type },
              outcome: "done",
              targetId: created.slug,
              targetType: "file",
            },
          ],
          id: created.slug,
          scanStatus: created.scanStatus,
        });
      }),

    findFile: (id) =>
      dbResultCall("read_file", async () => {
        const record = await db.orm.public.File.where((x) => x.slug.eq(id))
          .select(...fileSelectFields)
          .first();

        if (record === null) {
          return Result.succeed(null);
        }

        const ownerResult = await deriveOwner(db, record);

        if (Result.isFailure(ownerResult)) {
          return Result.fail(ownerResult.failure);
        }

        return toPrivateFile(record, ownerResult.success);
      }),

    resolveUploadOwner: (input) =>
      dbResultCall(
        "check_upload_scope",
        async () => await getUploadOwner(db, input)
      ),

    resolveAccess: (input) =>
      dbResultCall<AccessResult>("check_file", async () => {
        const record = await db.orm.public.File.where((x) =>
          x.slug.eq(input.documentId)
        )
          .select(...fileSelectFields)
          .first();

        if (record === null) {
          return Result.succeed({
            allowed: false,
            file: null,
            scope: "none",
          } satisfies AccessResult);
        }

        return await resolveRecordAccess(db, input.actor, record);
      }),

    resolveAccessByStorageKey: (input) =>
      dbResultCall<AccessResult | null>("check_file", async () => {
        const record = await db.orm.public.File.where((x) =>
          x.storageKey.eq(input.storageKey)
        )
          .select(...fileSelectFields)
          .first();

        if (record === null) {
          return Result.succeed(null);
        }

        return await resolveRecordAccess(db, input.actor, record);
      }),

    isPublicCompanyLogo: (storageKey) =>
      dbResultCall("check_file", async () => {
        const logo = await db.orm.public.Company.where((x) =>
          x.logoFile.some((r) =>
            and(
              r.scanStatus.neq("infected"),
              r.storageKey.eq(storageKey),
              r.visibility.eq("public")
            )
          )
        )
          .select("id")
          .first();

        return Result.succeed(logo !== null);
      }),

    isVerificationEvidence: (storageKey) =>
      dbResultCall("check_file", async () => {
        const evidence = await db.orm.public.CompanyDocument.where((x) =>
          x.file.some((r) => r.storageKey.eq(storageKey))
        )
          .select("id")
          .first();

        return Result.succeed(evidence !== null);
      }),

    listLibrary: (actorId) =>
      dbResultCall(
        "load_documents",
        async () => await loadLibraryWorkspace(db, actorId)
      ),

    createLibraryFile: (input: CreateLibraryFileInput) =>
      dbResultCall(
        "save_library_file",
        async () => await createLibraryFileInRepository(db, input)
      ),

    userBytes: (userId, lock) =>
      dbResultCall("load_documents", async () => {
        const id = toBigIntId(userId) ?? -1n;

        if (lock) {
          await db.orm.public.User.where({ id })
            .forUpdate()
            .select("id")
            .first();
        }

        const row = await db.orm.public.File.where((x) =>
          x.uploadedById.eq(id)
        ).aggregate((a) => ({ sum: a.sum("sizeBytes") }));

        return Result.succeed(Number(row.sum ?? 0n));
      }),
    sumStoredBytes: dbResultCall("load_documents", async () => {
      const row = await db.orm.public.File.aggregate((a) => ({
        sum: a.sum("sizeBytes"),
      }));

      return Result.map(
        decodeRowResult(storedBytesRowSchema, { _sum: { sizeBytes: row.sum } }),
        (decoded) => Number(decoded._sum.sizeBytes ?? 0n)
      );
    }),

    listExpiredUnreferencedFiles: (input) =>
      dbResultCall("load_documents", async () => {
        const rows = await db.orm.public.File.where(
          expiredUnreferencedWhere(input.now)
        )
          .select("slug", "storageKey")
          .orderBy([(x) => x.retentionExpiresAt.asc(), (x) => x.id.asc()])
          .limit(Math.max(0, Math.trunc(input.limit)))
          .all();

        return Result.map(
          Result.all(
            rows.map((row) =>
              decodeRowResult(expiredFileCandidateRowSchema, row)
            )
          ),
          (candidates) =>
            candidates.map((candidate) => ({
              id: candidate.slug,
              storageKey: candidate.storageKey,
            }))
        );
      }),

    deleteExpiredUnreferencedFile: (input) =>
      dbResultCall("check_file", async () => {
        const deleted = await db.orm.public.File.where((x) =>
          x.slug.eq(input.id)
        ).deleteAndCount();

        return Result.succeed(deleted === 1);
      }),
  }) satisfies DocumentsRepositoryContract;

const runOnRepository = <A, E>(
  use: (repository: DocumentsRepositoryContract) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createDocumentsRepositoryFor(db)));

export const createPrismaDocumentsRepository = () => {
  const repository: DocumentsRepositoryContract = {
    createDocument: (input) =>
      runOnRepository((repo) => repo.createDocument(input)),
    findFile: (id) => runOnRepository((repo) => repo.findFile(id)),
    resolveUploadOwner: (input) =>
      runOnRepository((repo) => repo.resolveUploadOwner(input)),
    resolveAccess: (input) =>
      runOnRepository((repo) => repo.resolveAccess(input)),
    resolveAccessByStorageKey: (input) =>
      runOnRepository((repo) => repo.resolveAccessByStorageKey(input)),
    isPublicCompanyLogo: (storageKey) =>
      runOnRepository((repo) => repo.isPublicCompanyLogo(storageKey)),
    isVerificationEvidence: (storageKey) =>
      runOnRepository((repo) => repo.isVerificationEvidence(storageKey)),
    listLibrary: (actorId) =>
      runOnRepository((repo) => repo.listLibrary(actorId)),
    createLibraryFile: (input) =>
      runOnRepository((repo) => repo.createLibraryFile(input)),
    canUploadCompanyLogo: (input) =>
      runOnRepository((repo) => repo.canUploadCompanyLogo(input)),
    createCompanyLogoFile: (input) =>
      runOnRepository((repo) => repo.createCompanyLogoFile(input)),
    userBytes: (id, lock) =>
      runOnRepository((repo) => repo.userBytes(id, lock)),
    sumStoredBytes: runOnRepository((repo) => repo.sumStoredBytes),
    listExpiredUnreferencedFiles: (input) =>
      runOnRepository((repo) => repo.listExpiredUnreferencedFiles(input)),
    deleteExpiredUnreferencedFile: (input) =>
      runOnRepository((repo) => repo.deleteExpiredUnreferencedFile(input)),
  };

  return repository;
};
