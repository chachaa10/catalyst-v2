import { randomUUID } from "node:crypto";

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
import { decodeRow } from "@core/shared/persistence-row";
import type {
  TransactionService,
  DatabaseClient,
} from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  companyDocumentOwnerRowSchema,
  createdFileRowSchema,
  entitySlugRowSchema,
  fileRecordSchema,
  idRowSchema,
  libraryCreatedFileRowSchema,
  libraryFileRowSchema,
  placementSlugRowSchema,
  profileResumeIdRowSchema,
  profileResumeRowSchema,
  profileUserIdRowSchema,
  slugRowSchema,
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
) => Promise<DerivedOwner | null>;

const fromStudentProfile: OwnerDerivation = async (db, fileId) => {
  const profileRow = await db.studentProfile.findFirst({
    select: { userId: true },
    where: { resumeFileId: fileId },
  });

  const profile =
    profileRow === null ? null : decodeRow(profileUserIdRowSchema, profileRow);

  return profile === null
    ? null
    : {
        ownerId: String(profile.userId),
        ownerType: "student_profile",
        type: "resume",
      };
};

const fromApplication: OwnerDerivation = async (db, fileId) => {
  const applicationRow = await db.application.findFirst({
    select: { slug: true },
    where: { resumeFileId: fileId },
  });

  const application =
    applicationRow === null ? null : decodeRow(slugRowSchema, applicationRow);

  return application === null
    ? null
    : { ownerId: application.slug, ownerType: "application", type: "resume" };
};

const fromCompanyDocument: OwnerDerivation = async (db, fileId) => {
  const documentRow = await db.companyDocument.findFirst({
    select: { company: { select: { slug: true } }, documentType: true },
    where: { fileId },
  });

  const document =
    documentRow === null
      ? null
      : decodeRow(companyDocumentOwnerRowSchema, documentRow);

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
  const companyRow = await db.company.findFirst({
    select: { slug: true },
    where: { logoFileId: fileId },
  });

  const company =
    companyRow === null ? null : decodeRow(slugRowSchema, companyRow);

  return company === null
    ? null
    : { ownerId: company.slug, ownerType: "company", type: "other" };
};

const fromSubmissionVersion: OwnerDerivation = async (db, fileId) => {
  const versionRow = await db.documentSubmissionVersion.findFirst({
    select: {
      submission: { select: { placement: { select: { slug: true } } } },
    },
    where: { fileId },
  });

  const version =
    versionRow === null
      ? null
      : decodeRow(submissionVersionOwnerRowSchema, versionRow);

  return version === null
    ? null
    : {
        ownerId: version.submission.placement.slug,
        ownerType: "placement",
        type: "other",
      };
};

const fromRequirementTemplate: OwnerDerivation = async (db, fileId) => {
  const templateRow = await db.requirementTemplate.findFirst({
    select: { slug: true },
    where: { fileId },
  });

  const template =
    templateRow === null ? null : decodeRow(slugRowSchema, templateRow);

  return template === null
    ? null
    : {
        ownerId: template.slug,
        ownerType: "requirement_template",
        type: "ojt_template",
      };
};

const fromWeeklyReport: OwnerDerivation = async (db, fileId) => {
  const reportRow = await db.weeklyReport.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingFileId: fileId },
  });

  const report =
    reportRow === null ? null : decodeRow(placementSlugRowSchema, reportRow);

  return report === null
    ? null
    : {
        ownerId: report.placement.slug,
        ownerType: "placement",
        type: "weekly_report",
      };
};

const fromTimeRecord: OwnerDerivation = async (db, fileId) => {
  const recordRow = await db.timeRecord.findFirst({
    select: { placement: { select: { slug: true } } },
    where: { supportingEvidenceFileId: fileId },
  });

  const record =
    recordRow === null ? null : decodeRow(placementSlugRowSchema, recordRow);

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

const toPrivateFile = (recordInput: FileRecord, owner: DerivedOwner) => {
  const record = decodeRow(fileRecordSchema, recordInput);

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

const libraryScanStatus = (status: string): ScanStatus =>
  status === "clean" || status === "infected" ? status : "pending";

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
): LibraryFileRow => {
  const row = decodeRow(libraryFileRowSchema, rowInput);

  return {
    createdAt: row.createdAt.toISOString(),
    fileName: row.originalFilename,
    id: row.slug,
    kind,
    mimeType: row.mimeType,
    scanStatus: libraryScanStatus(row.scanStatus),
    sizeBytes: Number(row.sizeBytes),
  };
};

const libraryFileSelect = {
  createdAt: true,
  mimeType: true,
  originalFilename: true,
  scanStatus: true,
  sizeBytes: true,
  slug: true,
} as const;

const libraryDocumentTypes = (kind: LibraryFileKind): DocumentType =>
  kind === "supporting" || kind === "previous_resume" ? "other" : "resume";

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

          const created = decodeRow(
            createdFileRowSchema,
            await db.file.create({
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
            })
          );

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
        try: async () => {
          const userId = toBigIntId(actorId);

          if (userId === null) {
            return {
              currentResume: null,
              previousResumes: [],
              supporting: [],
            } satisfies LibraryWorkspaceData;
          }

          const profileRow = await db.studentProfile.findUnique({
            select: {
              resumeFile: { select: libraryFileSelect },
            },
            where: { userId },
          });

          if (profileRow === null) {
            return {
              currentResume: null,
              previousResumes: [],
              supporting: [],
            } satisfies LibraryWorkspaceData;
          }

          const profile = decodeRow(profileResumeRowSchema, profileRow);

          const photoLogs = (
            await db.auditLog.findMany({
              select: { entitySlug: true },
              where: {
                action: {
                  in: ["profile.photo.update", "profile.photo.remove"],
                },
                actorId: userId,
                entityType: "file",
              },
            })
          ).map((row) => decodeRow(entitySlugRowSchema, row));

          const photoSlugs = new Set(
            photoLogs.flatMap((row) =>
              row.entitySlug === null ? [] : [row.entitySlug]
            )
          );

          const replacements = (
            await db.auditLog.findMany({
              select: { entitySlug: true },
              where: {
                action: "document.library_replace",
                actorId: userId,
                entityType: "file",
              },
            })
          ).map((row) => decodeRow(entitySlugRowSchema, row));

          const previousSlugs = new Set(
            replacements.flatMap((row) =>
              row.entitySlug === null ? [] : [row.entitySlug]
            )
          );

          const excludedSlugs = [...new Set([...photoSlugs, ...previousSlugs])];

          const previousFiles =
            previousSlugs.size === 0
              ? []
              : (
                  await db.file.findMany({
                    orderBy: { createdAt: "desc" },
                    select: libraryFileSelect,
                    where: {
                      uploadedById: userId,
                      visibility: "private",
                      slug: {
                        in: [...previousSlugs],
                        ...(photoSlugs.size > 0
                          ? { notIn: [...photoSlugs] }
                          : {}),
                      },
                    },
                  })
                ).map((row) => decodeRow(libraryFileRowSchema, row));

          const supportingFiles = (
            await db.file.findMany({
              orderBy: { createdAt: "desc" },
              select: libraryFileSelect,
              where: {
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
                ...(excludedSlugs.length > 0
                  ? { slug: { notIn: excludedSlugs } }
                  : {}),
              },
            })
          ).map((row) => decodeRow(libraryFileRowSchema, row));

          const previousResumes = previousFiles.map((file) =>
            toLibraryFile(file, "previous_resume")
          );

          const supporting = supportingFiles.map((file) =>
            toLibraryFile(file, "supporting")
          );

          return {
            currentResume:
              profile.resumeFile === null
                ? null
                : toLibraryFile(profile.resumeFile, "resume"),
            previousResumes,
            supporting,
          } satisfies LibraryWorkspaceData;
        },
      }),

    createLibraryFile: (input: CreateLibraryFileInput) =>
      Effect.tryPromise({
        catch: (cause) => asDocumentError(cause, "save_library_file"),
        try: async () => {
          const userId = toBigIntId(input.actorId);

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

          const decodedUser = decodeRow(idRowSchema, user);

          let replacedResume: LibraryFileRow | null = null;

          const profileRow =
            input.kind === "resume"
              ? await db.studentProfile.findUnique({
                  select: {
                    id: true,
                    resumeFile: { select: libraryFileSelect },
                  },
                  where: { userId: decodedUser.id },
                })
              : null;

          const profile =
            profileRow === null
              ? null
              : decodeRow(profileResumeIdRowSchema, profileRow);

          if (input.kind === "resume") {
            if (profile === null) {
              throw notFoundError("student_record");
            }

            if (profile.resumeFile !== null) {
              replacedResume = toLibraryFile(
                profile.resumeFile,
                "previous_resume"
              );
            }
          }

          const created = decodeRow(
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

          if (input.kind === "resume" && profile !== null) {
            await db.studentProfile.update({
              data: { resumeFileId: created.id },
              where: { id: profile.id },
            });
          }

          if (replacedResume !== null) {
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
          }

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
            replacedResume,
          } satisfies CreateLibraryFileResult;
        },
      }),
  }) satisfies DocumentsRepositoryContract;

const runOnRepository = <A, E>(
  use: (
    repository: DocumentsRepositoryContract
  ) => Effect.Effect<A, E, TransactionService>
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
