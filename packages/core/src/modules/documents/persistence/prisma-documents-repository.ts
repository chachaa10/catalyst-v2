import { randomUUID } from "node:crypto";

import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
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
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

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
) => Promise<DerivedOwner | null>;

const fromStudentProfile: OwnerDerivation = async (db, fileId) => {
  const profile = await db.studentProfile.findFirst({
    select: { userId: true },
    where: { resumeFileId: fileId },
  });

  return profile === null
    ? null
    : {
        ownerId: String(profile.userId),
        ownerType: "student_profile",
        type: "resume",
      };
};

const fromApplication: OwnerDerivation = async (db, fileId) => {
  const application = await db.application.findFirst({
    select: { slug: true },
    where: { resumeFileId: fileId },
  });

  return application === null
    ? null
    : { ownerId: application.slug, ownerType: "application", type: "resume" };
};

const fromCompanyDocument: OwnerDerivation = async (db, fileId) => {
  const document = await db.companyDocument.findFirst({
    select: { company: { select: { slug: true } }, documentType: true },
    where: { fileId },
  });

  return document === null
    ? null
    : {
        ownerId: document.company.slug,
        ownerType: "company",
        type:
          Object.entries(companyDocumentTypes).find(
            ([key]) => key === document.documentType
          )?.[1] ?? "other",
      };
};

const fromCompanyLogo: OwnerDerivation = async (db, fileId) => {
  const company = await db.company.findFirst({
    select: { slug: true },
    where: { logoFileId: fileId },
  });

  return company === null
    ? null
    : { ownerId: company.slug, ownerType: "company", type: "other" };
};

const fromSubmissionVersion: OwnerDerivation = async (db, fileId) => {
  const version = await db.documentSubmissionVersion.findFirst({
    select: {
      submission: { select: { placement: { select: { slug: true } } } },
    },
    where: { fileId },
  });

  return version === null
    ? null
    : {
        ownerId: version.submission.placement.slug,
        ownerType: "placement",
        type: "other",
      };
};

const fromRequirementTemplate: OwnerDerivation = async (db, fileId) => {
  const template = await db.requirementTemplate.findFirst({
    select: { slug: true },
    where: { fileId },
  });

  return template === null
    ? null
    : {
        ownerId: template.slug,
        ownerType: "requirement_template",
        type: "ojt_template",
      };
};

const fromWeeklyReport: OwnerDerivation = async (db, fileId) => {
  const report = await db.weeklyReport.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingFileId: fileId },
  });

  return report === null
    ? null
    : {
        ownerId: report.placement.slug,
        ownerType: "placement",
        type: "weekly_report",
      };
};

const fromTimeRecord: OwnerDerivation = async (db, fileId) => {
  const record = await db.timeRecord.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingEvidenceFileId: fileId },
  });

  return record === null
    ? null
    : {
        ownerId: record.placement.slug,
        ownerType: "placement",
        type: "other",
      };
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
];

type OwnerDerivationAt = (
  db: DatabaseClient,
  fileId: bigint,
  index: number
) => Promise<DerivedOwner | null>;

const deriveOwnerAt: OwnerDerivationAt = async (db, fileId, index) => {
  const derive = derivations[index];

  if (derive === undefined) {
    return null;
  }

  const owner = await derive(db, fileId);

  if (owner !== null) {
    return owner;
  }

  return await deriveOwnerAt(db, fileId, index + 1);
};

const deriveOwner = async (db: DatabaseClient, file: FileRecord) => {
  const owner = await deriveOwnerAt(db, file.id, 0);

  if (owner !== null) {
    return owner;
  }

  return {
    ownerId: String(file.uploadedById),
    ownerType: "unowned",
    type: "other",
  } satisfies DerivedOwner;
};

const toPrivateFile = (record: FileRecord, owner: DerivedOwner) => {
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
};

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

const employerAllows = async (
  db: DatabaseClient,
  actorId: bigint,
  owner: DerivedOwner
) => {
  if (owner.ownerType === "company") {
    const company = await db.company.findFirst({
      select: { id: true },
      where: { employerUserId: actorId, slug: owner.ownerId },
    });

    return company !== null;
  }

  if (owner.ownerType === "application") {
    const application = await db.application.findFirst({
      select: { id: true },
      where: {
        posting: { company: { employerUserId: actorId } },
        slug: owner.ownerId,
      },
    });

    return application !== null;
  }

  return false;
};

const isAllowed = async (
  db: DatabaseClient,
  actor: ActorLike,
  owner: DerivedOwner
) => {
  const actorId = toBigIntId(actor.userId);

  if (actorId === null) {
    return false;
  }

  if (actor.role === "company_manager") {
    return owner.ownerType === "company";
  }

  if (actor.role === "student") {
    return await studentAllows(db, actorId, owner);
  }

  if (actor.role === "adviser") {
    return await adviserAllows(db, actorId, owner);
  }

  if (actor.role === "employer") {
    return await employerAllows(db, actorId, owner);
  }

  return false;
};

const notFoundError = (reason: "student_record") =>
  documentNotFoundError(reason);

const asDocumentError = (cause: unknown, reason: DocumentDatabaseReason) =>
  isDocumentError(cause) ? cause : documentDatabaseError(reason, cause);

const libraryScanStatus = (status: string) => {
  let scanStatus: ScanStatus = "pending";

  if (status === "clean" || status === "infected") {
    scanStatus = status;
  }

  return scanStatus;
};

const toLibraryFile = (
  row: {
    createdAt: Date;
    mimeType: string;
    originalFilename: string;
    scanStatus: string;
    sizeBytes: bigint;
    slug: string;
  },
  kind: LibraryFileKind
) => ({
  createdAt: row.createdAt.toISOString(),
  fileName: row.originalFilename,
  id: row.slug,
  kind,
  mimeType: row.mimeType,
  scanStatus: libraryScanStatus(row.scanStatus),
  sizeBytes: Number(row.sizeBytes),
});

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

const emptyLibraryWorkspace = () =>
  ({
    currentResume: null,
    previousResumes: [],
    supporting: [],
  }) satisfies LibraryWorkspaceData;

const auditSlugs = async (
  db: DatabaseClient,
  actorId: bigint,
  actions: readonly string[]
) => {
  const rows = await db.auditLog.findMany({
    select: { entitySlug: true },
    where: {
      action: { in: [...actions] },
      actorId,
      entityType: "file",
    },
  });

  return new Set(
    rows.flatMap((row) => (row.entitySlug === null ? [] : [row.entitySlug]))
  );
};

const previousLibraryFiles = async (
  db: DatabaseClient,
  userId: bigint,
  previousSlugs: ReadonlySet<string>,
  photoSlugs: ReadonlySet<string>
) => {
  if (previousSlugs.size === 0) {
    return [];
  }

  const slugFilter =
    photoSlugs.size > 0
      ? { in: [...previousSlugs], notIn: [...photoSlugs] }
      : { in: [...previousSlugs] };

  return await db.file.findMany({
    orderBy: { createdAt: "desc" },
    select: libraryFileSelect,
    where: {
      uploadedById: userId,
      visibility: "private",
      slug: slugFilter,
    },
  });
};

const supportingLibraryFiles = async (
  db: DatabaseClient,
  userId: bigint,
  excludedSlugs: readonly string[]
) => {
  const baseWhere: Prisma.FileWhereInput = {
    accountCorrectionRequests: { none: {} },
    announcementFiles: { none: {} },
    applications: { none: {} },
    companies: { none: {} },
    companyChangeRequests: { none: {} },
    companyDocuments: { none: {} },
    documentSubmissionVersions: { none: {} },
    employerClaims: { none: {} },
    externalPlacementRequests: { none: {} },
    requirementTemplates: { none: {} },
    studentProfiles: { none: {} },
    threadMessageFiles: { none: {} },
    timeRecords: { none: {} },
    uploadedById: userId,
    visibility: "private",
    weeklyReports: { none: {} },
  };

  const where: Prisma.FileWhereInput =
    excludedSlugs.length > 0
      ? { ...baseWhere, slug: { notIn: [...excludedSlugs] } }
      : baseWhere;

  return await db.file.findMany({
    orderBy: { createdAt: "desc" },
    select: libraryFileSelect,
    where,
  });
};

const loadLibraryWorkspace = async (db: DatabaseClient, actorId: string) => {
  const userId = toBigIntId(actorId);

  if (userId === null) {
    return emptyLibraryWorkspace();
  }

  const profile = await db.studentProfile.findUnique({
    select: {
      resumeFile: { select: libraryFileSelect },
    },
    where: { userId },
  });

  if (profile === null) {
    return emptyLibraryWorkspace();
  }

  const photoSlugs = await auditSlugs(db, userId, [
    "profile.photo.update",
    "profile.photo.remove",
  ]);

  const previousSlugs = await auditSlugs(db, userId, [
    "document.library_replace",
  ]);

  const excludedSlugs = [...new Set([...photoSlugs, ...previousSlugs])];

  const previousFiles = await previousLibraryFiles(
    db,
    userId,
    previousSlugs,
    photoSlugs
  );

  const supportingFiles = await supportingLibraryFiles(
    db,
    userId,
    excludedSlugs
  );

  return {
    currentResume:
      profile.resumeFile === null
        ? null
        : toLibraryFile(profile.resumeFile, "resume"),
    previousResumes: previousFiles.map((file) =>
      toLibraryFile(file, "previous_resume")
    ),
    supporting: supportingFiles.map((file) =>
      toLibraryFile(file, "supporting")
    ),
  } satisfies LibraryWorkspaceData;
};

const findLibraryActor = async (db: DatabaseClient, actorId: string) => {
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

  return user;
};

const loadLibraryResumeSource = async (
  db: DatabaseClient,
  userId: bigint,
  kind: LibraryFileKind
) => {
  if (kind !== "resume") {
    return { profileId: null, replacedResume: null };
  }

  const profile = await db.studentProfile.findUnique({
    select: {
      id: true,
      resumeFile: { select: libraryFileSelect },
    },
    where: { userId },
  });

  if (profile === null) {
    throw notFoundError("student_record");
  }

  return {
    profileId: profile.id,
    replacedResume:
      profile.resumeFile === null
        ? null
        : toLibraryFile(profile.resumeFile, "previous_resume"),
  };
};

const appendLibraryReplaceAudit = async (
  db: DatabaseClient,
  input: CreateLibraryFileInput,
  replacedResume: LibraryFileRow | null
) => {
  if (replacedResume === null) {
    return;
  }

  await appendAuditRow(db, {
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
};

const createLibraryFileFor = async (
  db: DatabaseClient,
  input: CreateLibraryFileInput
) => {
  const user = await findLibraryActor(db, input.actorId);
  const resumeSource = await loadLibraryResumeSource(db, user.id, input.kind);

  const created = await db.file.create({
    data: {
      mimeType: input.mimeType,
      originalFilename: input.fileName,
      scanStatus: "pending",
      sizeBytes: BigInt(input.sizeBytes),
      slug: randomUUID(),
      storageKey: input.storageKey,
      uploadedById: user.id,
      visibility: "private",
    },
    select: { ...libraryFileSelect, id: true },
  });

  if (resumeSource.profileId !== null) {
    await db.studentProfile.update({
      data: { resumeFileId: created.id },
      where: { id: resumeSource.profileId },
    });
  }

  await appendLibraryReplaceAudit(db, input, resumeSource.replacedResume);

  await appendAuditRow(db, {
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

  return {
    file: toLibraryFile(created, input.kind),
    replacedResume: resumeSource.replacedResume,
  } satisfies CreateLibraryFileResult;
};

const createDocumentsRepositoryFor = (db: DatabaseClient) =>
  ({
    createDocument: (input: DocumentUploadInput) =>
      Effect.tryPromise({
        catch: (cause) => asDocumentError(cause, "record_file"),
        try: async () => {
          const resolvedOwnerId = await getUploadOwner(db, input);

          if (resolvedOwnerId !== input.ownerId) {
            throw documentForbiddenError("upload_scope");
          }

          const uploadedById = toBigIntId(input.actor.userId);

          if (uploadedById === null) {
            throw documentForbiddenError("upload_scope");
          }

          const created = await db.file.create({
            data: {
              mimeType: input.detectedType ?? input.declaredType,
              originalFilename: input.fileName,
              scanStatus: "pending",
              sizeBytes: BigInt(input.sizeBytes),
              slug: randomUUID(),
              storageKey: input.storageKey,
              uploadedById,
            },
            select: { scanStatus: true, slug: true },
          });

          await appendAuditRow(db, {
            action: "document.upload",
            actorId: input.actor.userId,
            actorRole: input.actor.role,
            metadata: { sizeBytes: input.sizeBytes, type: input.type },
            outcome: "done",
            targetId: created.slug,
            targetType: "file",
          });

          return {
            id: created.slug,
            scanStatus: "pending" as const,
          };
        },
      }),

    findFile: (id) =>
      Effect.tryPromise({
        catch: () => documentDatabaseError("read_file"),
        try: async () => {
          const record = await db.file.findUnique({
            select: fileSelect,
            where: { slug: id },
          });

          if (record === null) {
            return null;
          }

          return toPrivateFile(record, await deriveOwner(db, record));
        },
      }),

    resolveUploadOwner: (input) =>
      Effect.tryPromise({
        catch: () => documentDatabaseError("check_upload_scope"),
        try: async () => await getUploadOwner(db, input),
      }),

    resolveAccess: (input) =>
      Effect.tryPromise({
        catch: () => documentDatabaseError("check_file"),
        try: async () => {
          const record = await db.file.findUnique({
            select: fileSelect,
            where: { slug: input.documentId },
          });

          if (record === null) {
            return { allowed: false, file: null, scope: "none" };
          }

          const owner = await deriveOwner(db, record);
          const actorId = toBigIntId(input.actor.userId);

          const ownStudentUpload =
            input.actor.role === "student" &&
            actorId !== null &&
            record.uploadedById === actorId;

          return {
            allowed:
              ownStudentUpload || (await isAllowed(db, input.actor, owner)),
            file: toPrivateFile(record, owner),
            scope: owner.ownerType,
          };
        },
      }),

    listLibrary: (actorId) =>
      Effect.tryPromise({
        catch: (cause) => asDocumentError(cause, "load_documents"),
        try: async () => await loadLibraryWorkspace(db, actorId),
      }),

    createLibraryFile: (input: CreateLibraryFileInput) =>
      Effect.tryPromise({
        catch: (cause) => asDocumentError(cause, "save_library_file"),
        try: async () => await createLibraryFileFor(db, input),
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
    listLibrary: (actorId) =>
      runOnRepository((repo) => repo.listLibrary(actorId)),
    createLibraryFile: (input) =>
      runOnRepository((repo) => repo.createLibraryFile(input)),
  };

  return repository;
};
