import { randomUUID } from "node:crypto";

import type { Prisma } from "@catalyst-v2/db/generated";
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
import { Effect, pipe, Predicate, Result } from "effect";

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

const fileSelect = {
  id: true,
  mimeType: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
  storageKey: true,
  uploadedById: true,
} as const;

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
  const profileRow = await db.studentProfile.findFirst({
    select: { userId: true },
    where: { resumeFileId: fileId },
  });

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
  const applicationRow = await db.application.findFirst({
    select: { slug: true },
    where: { resumeFileId: fileId },
  });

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
  const documentRow = await db.companyDocument.findFirst({
    select: { company: { select: { slug: true } }, documentType: true },
    where: { fileId },
  });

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
  const companyRow = await db.company.findFirst({
    select: { slug: true },
    where: { logoFileId: fileId },
  });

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
  const versionRow = await db.documentSubmissionVersion.findFirst({
    select: {
      submission: { select: { placement: { select: { slug: true } } } },
    },
    where: { fileId },
  });

  if (versionRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(submissionVersionOwnerRowSchema, versionRow);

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
  const templateRow = await db.requirementTemplate.findFirst({
    select: { slug: true },
    where: { fileId },
  });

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
  const reportRow = await db.weeklyReport.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingFileId: fileId },
  });

  if (reportRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(placementSlugRowSchema, reportRow);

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
  const recordRow = await db.timeRecord.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingEvidenceFileId: fileId },
  });

  if (recordRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(placementSlugRowSchema, recordRow);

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
  const offerRow = await db.offer.findFirst({
    select: { slug: true },
    where: { companyPdfFileId: fileId },
  });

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
  const link = await db.threadMessageFile.findFirst({
    select: {
      message: {
        select: { thread: { select: { slug: true } } },
      },
    },
    where: { fileId },
  });

  if (link === null) {
    return Result.succeed(null);
  }

  return Result.succeed({
    ownerId: link.message.thread.slug,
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

const studentAllows = async (
  db: DatabaseClient,
  actorId: bigint,
  owner: DerivedOwner
) => {
  if (owner.ownerType === "student_profile") {
    return owner.ownerId === String(actorId);
  }

  if (owner.ownerType === "placement") {
    const placement = await db.placement.findFirst({
      select: { id: true },
      where: { slug: owner.ownerId, studentId: actorId },
    });

    return placement !== null;
  }

  if (owner.ownerType === "offer") {
    const offer = await db.offer.findFirst({
      select: { id: true },
      where: { application: { studentId: actorId }, slug: owner.ownerId },
    });

    return offer !== null;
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
    const placement = await db.placement.findFirst({
      select: { id: true },
      where: { adviserId: actorId, slug: owner.ownerId },
    });

    return placement !== null;
  }

  if (owner.ownerType === "requirement_template") {
    const template = await db.requirementTemplate.findFirst({
      select: { id: true },
      where: { slug: owner.ownerId, uploadedById: actorId },
    });

    return template !== null;
  }

  return false;
};

const revokedApplicationStatuses = ["rejected", "withdrawn", "closed"] as const;

const snapshotDocumentIds = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value)) {
    return [];
  }

  const { entries } = value;

  if (!Array.isArray(entries)) {
    return [];
  }

  return entries.flatMap((entry) => {
    if (!Predicate.isObject(entry)) {
      return [];
    }

    const { documentId } = entry;

    return Predicate.isString(documentId) ? [documentId] : [];
  });
};

const accessibleCompanyIdsFor = async (db: DatabaseClient, actorId: bigint) => {
  const companies = await db.company.findMany({
    select: { id: true, slug: true },
    where: {
      OR: [
        { employerUserId: actorId },
        {
          employerClaims: {
            some: { claimantId: actorId, status: "approved" },
          },
        },
        {
          companyRepresentatives: {
            some: { status: "active", userId: actorId },
          },
        },
      ],
    },
  });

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
    return true;
  }

  const companyIds = companies.map((company) => company.id);

  if (owner.ownerType === "offer") {
    const offer = await db.offer.findFirst({
      select: { id: true },
      where: {
        application: { posting: { companyId: { in: companyIds } } },
        slug: owner.ownerId,
      },
    });

    return offer !== null;
  }

  const applications = await db.application.findMany({
    select: {
      documentsSnapshot: true,
      endorsementFileId: true,
      resumeFileId: true,
      slug: true,
    },
    where: {
      posting: { companyId: { in: companyIds } },
      status: { notIn: [...revokedApplicationStatuses] },
    },
  });

  return applications.some(
    (application) =>
      application.resumeFileId === file.id ||
      application.endorsementFileId === file.id ||
      snapshotDocumentIds(application.documentsSnapshot).includes(file.slug)
  );
};

const conversationUserSelect = {
  archivedAt: true,
  banned: true,
  id: true,
  status: true,
} as const;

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

  const thread = await db.communicationThread.findFirst({
    select: {
      id: true,
      subjectId: true,
      subjectType: true,
      threadParticipants: {
        select: { id: true },
        where: { userId: actorId },
      },
    },
    where: { slug: threadSlug },
  });

  if (thread === null) {
    return false;
  }

  if (thread.subjectType !== "internship_application") {
    return thread.threadParticipants.length > 0;
  }

  const application = await db.application.findUnique({
    select: {
      posting: {
        select: {
          company: {
            select: {
              archivedAt: true,
              companyRepresentatives: {
                select: { user: { select: conversationUserSelect } },
                where: {
                  isAuthorizedRepresentative: true,
                  status: "active",
                  userId: { not: null },
                },
              },
              employerClaims: {
                select: { claimant: { select: conversationUserSelect } },
                where: { status: "approved" },
              },
              employerUser: { select: conversationUserSelect },
              employerUserId: true,
              status: true,
              vacantAt: true,
            },
          },
          takedownStatus: true,
        },
      },
      status: true,
      studentId: true,
    },
    where: { id: thread.subjectId },
  });

  if (application === null) {
    return false;
  }

  const { company } = application.posting;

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
    takedownStatus: application.posting.takedownStatus,
  };

  return applicationConversationAccessFor({
    actor: { role: actor.role, userId: actor.userId },
    facts,
  }).authorized;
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

const libraryFileSelect = {
  createdAt: true,
  mimeType: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
} as const;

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
  action: NonNullable<Prisma.AuditLogWhereInput["action"]>
) => {
  const rows = await db.auditLog.findMany({
    select: { entitySlug: true },
    where: { action, actorId: userId, entityType: "file" },
  });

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

  const where: Prisma.FileWhereInput = {
    uploadedById: userId,
    visibility: "private",
    slug: { in: [...previousSlugs] },
  };

  if (photoSlugs.size > 0) {
    where.slug = { in: [...previousSlugs], notIn: [...photoSlugs] };
  }

  const rows = await db.file.findMany({
    orderBy: { createdAt: "desc" },
    select: libraryFileSelect,
    where,
  });

  return Result.all(
    rows.map((row) => decodeRowResult(libraryFileRowSchema, row))
  );
};

const librarySupportingFiles = async (
  db: DatabaseClient,
  userId: bigint,
  excludedSlugs: readonly string[]
) => {
  const where: Prisma.FileWhereInput = {
    accountCorrectionRequests: { none: {} },
    announcementFiles: { none: {} },
    applications: { none: {} },
    companies: { none: {} },
    companyChangeRequests: { none: {} },
    companyDocuments: { none: {} },
    documentSubmissionVersions: { none: {} },
    pefEvent: null,
    narrativeDraft: null,
    employerClaims: { none: {} },
    externalPlacementRequests: { none: {} },
    offerCompanyPdfs: { none: {} },
    requirementTemplates: { none: {} },
    studentProfiles: { none: {} },
    threadMessageFiles: { none: {} },
    timeRecords: { none: {} },
    uploadedById: userId,
    visibility: "private",
    weeklyReports: { none: {} },
  };

  if (excludedSlugs.length > 0) {
    where.slug = { notIn: [...excludedSlugs] };
  }

  const rows = await db.file.findMany({
    orderBy: { createdAt: "desc" },
    select: libraryFileSelect,
    where,
  });

  return Result.all(
    rows.map((row) => decodeRowResult(libraryFileRowSchema, row))
  );
};

const expiredUnreferencedWhere = (now: Date) => {
  const where = {
    accountCorrectionRequests: { none: {} },
    announcementFiles: { none: {} },
    applications: { none: {} },
    companies: { none: {} },
    companyChangeRequests: { none: {} },
    companyDocuments: { none: {} },
    documentSubmissionVersions: { none: {} },
    narrativeDraft: null,
    employerClaims: { none: {} },
    externalPlacementRequests: { none: {} },
    offerCompanyPdfs: { none: {} },
    requirementTemplates: { none: {} },
    retentionExpiresAt: { lte: now },
    studentProfiles: { none: {} },
    threadMessageFiles: { none: {} },
    timeRecords: { none: {} },
    weeklyReports: { none: {} },
  } satisfies Prisma.FileWhereInput;

  return where;
};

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

  const user = await db.user.findFirst({
    select: { id: true },
    where: {
      archivedAt: null,
      id: userId,
      role: "student",
    },
  });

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

  const profileRow = await db.studentProfile.findUnique({
    select: {
      id: true,
      resumeFile: { select: libraryFileSelect },
    },
    where: { userId },
  });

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

  const profileRow = await db.studentProfile.findUnique({
    select: {
      resumeFile: { select: libraryFileSelect },
    },
    where: { userId },
  });

  if (profileRow === null) {
    return Result.succeed(emptyLibrary());
  }

  const profileResult = decodeRowResult(profileResumeRowSchema, profileRow);

  if (Result.isFailure(profileResult)) {
    return Result.fail(profileResult.failure);
  }

  const profile = profileResult.success;

  const photoLogsResult = await auditEntitySlugs(db, userId, {
    in: ["profile.photo.update", "profile.photo.remove"],
  });

  const replacementsResult = await auditEntitySlugs(
    db,
    userId,
    "document.library_replace"
  );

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
    await db.file.create({
      data: {
        mimeType: input.mimeType,
        originalFilename: input.fileName,
        scanStatus: "pending",
        sizeBytes: BigInt(input.sizeBytes),
        slug: randomUUID(),
        storageKey: input.storageKey,
        uploadedById: decodedUser.id,
        visibility: "private",
      },
      select: { ...libraryFileSelect, id: true },
    })
  );

  if (Result.isFailure(createdResult)) {
    return Result.fail(createdResult.failure);
  }

  const created = createdResult.success;

  if (input.kind === "resume" && profile !== null) {
    await db.studentProfile.update({
      data: { resumeFileId: created.id },
      where: { id: profile.id },
    });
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

const createDocumentsRepositoryFor = (db: DatabaseClient) =>
  ({
    createCompanyLogoFile: (input) =>
      dbResultCall("record_file", async () => {
        const actorId = toBigIntId(input.actorId) ?? 0n;

        const row = await db.file.create({
          data: {
            mimeType: input.mimeType,
            originalFilename: input.fileName,
            scanStatus: "clean",
            sizeBytes: BigInt(input.sizeBytes),
            slug: randomUUID(),
            storageKey: input.storageKey,
            uploadedById: actorId,
            visibility: "public",
          },
          select: { id: true, slug: true },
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
          await db.file.create({
            data: {
              mimeType: input.detectedType ?? input.declaredType,
              originalFilename: input.fileName,
              scanStatus: input.scanStatus ?? "pending",
              sizeBytes: BigInt(input.sizeBytes),
              slug: randomUUID(),
              storageKey: input.storageKey,
              uploadedById,
            },
            select: { scanStatus: true, slug: true },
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
        const record = await db.file.findUnique({
          select: fileSelect,
          where: { slug: id },
        });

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
        const record = await db.file.findUnique({
          select: fileSelect,
          where: { slug: input.documentId },
        });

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
        const record = await db.file.findFirst({
          select: fileSelect,
          where: { storageKey: input.storageKey },
        });

        if (record === null) {
          return Result.succeed(null);
        }

        return await resolveRecordAccess(db, input.actor, record);
      }),

    isVerificationEvidence: (storageKey) =>
      dbResultCall("check_file", async () => {
        const evidence = await db.companyDocument.findFirst({
          select: { id: true },
          where: { file: { storageKey } },
        });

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
          await db.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
        }

        const row = await db.file.aggregate({
          where: { uploadedById: id },
          _sum: { sizeBytes: true },
        });

        return Result.succeed(Number(row._sum.sizeBytes ?? 0n));
      }),
    sumStoredBytes: dbResultCall("load_documents", async () => {
      const row = await db.file.aggregate({
        _sum: { sizeBytes: true },
      });

      return Result.map(decodeRowResult(storedBytesRowSchema, row), (decoded) =>
        Number(decoded._sum.sizeBytes ?? 0n)
      );
    }),

    listExpiredUnreferencedFiles: (input) =>
      dbResultCall("load_documents", async () => {
        const rows = await db.file.findMany({
          orderBy: [{ retentionExpiresAt: "asc" }, { id: "asc" }],
          select: { slug: true, storageKey: true },
          take: Math.max(0, Math.trunc(input.limit)),
          where: expiredUnreferencedWhere(input.now),
        });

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
        const deleted = await db.file.deleteMany({
          where: {
            ...expiredUnreferencedWhere(input.now),
            slug: input.id,
          },
        });

        return Result.succeed(deleted.count === 1);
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
    isVerificationEvidence: (storageKey) =>
      runOnRepository((repo) => repo.isVerificationEvidence(storageKey)),
    listLibrary: (actorId) =>
      runOnRepository((repo) => repo.listLibrary(actorId)),
    createLibraryFile: (input) =>
      runOnRepository((repo) => repo.createLibraryFile(input)),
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
