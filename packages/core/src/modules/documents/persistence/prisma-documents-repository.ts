import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  DocumentUploadInput,
  DocumentsRepository,
  PrivateFile,
} from "@core/modules/documents/application/ports/documents-repository";
import type {
  DocumentType,
  ScanStatus,
} from "@core/modules/documents/domain/file-policy";
import { databaseError } from "@core/shared/errors";
import { toBigIntId } from "@core/shared/keys";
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
  db: Database,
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
  db: Database,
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

const deriveOwner = async (db: Database, file: FileRecord) => {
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
  db: Database,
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

  return false;
};

const adviserAllows = async (
  db: Database,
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
  db: Database,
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
  db: Database,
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

export const createPrismaDocumentsRepository = (db: Database) =>
  ({
    createDocument: (input: DocumentUploadInput) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not record the file."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const resolvedOwnerId = await getUploadOwner(tx, input);

            if (resolvedOwnerId !== input.ownerId) {
              throw new Error("You cannot upload files for this record.");
            }

            const uploadedById = toBigIntId(input.actor.userId);

            if (uploadedById === null) {
              throw new Error("You cannot upload files for this record.");
            }

            const created = await tx.file.create({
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

            await appendAuditRow(tx, {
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
          }),
      }),

    findFile: (id) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the file."),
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
        catch: () => databaseError("Could not check the upload scope."),
        try: async () => await getUploadOwner(db, input),
      }),

    resolveAccess: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not check the file."),
        try: async () => {
          const record = await db.file.findUnique({
            select: fileSelect,
            where: { slug: input.documentId },
          });

          if (record === null) {
            return { allowed: false, file: null, scope: "none" };
          }

          const owner = await deriveOwner(db, record);

          return {
            allowed: await isAllowed(db, input.actor, owner),
            file: toPrivateFile(record, owner),
            scope: owner.ownerType,
          };
        },
      }),
  }) satisfies DocumentsRepositoryContract;
