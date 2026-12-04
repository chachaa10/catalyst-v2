import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import type {
  DocumentUploadInput,
  DocumentsRepository,
  FileAccess,
  PrivateFile,
} from "@core/modules/documents/application/ports/documents-repository";
import {
  documentTypes,
  scanStatuses,
} from "@core/modules/documents/domain/file-policy";
import type { ErrorCode } from "@core/shared/errors";
import { AppError, databaseError } from "@core/shared/errors";
import { Effect } from "effect";

import { getUploadOwner } from "./prisma-upload-owner";

const fileSelect = {
  declaredType: true,
  fileName: true,
  id: true,
  ownerId: true,
  ownerType: true,
  scanStatus: true,
  sizeBytes: true,
  storageKey: true,
  type: true,
} as const;

type DocumentsRepositoryContract = typeof DocumentsRepository.Service;

class RepositoryFailureError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "RepositoryFailureError";
  }
}

interface FileRecord {
  declaredType: string;
  fileName: string;
  id: string;
  ownerId: string;
  ownerType: string;
  scanStatus: string;
  sizeBytes: number;
  storageKey: string;
  type: string;
}

const isOneOf = <T extends string>(
  values: readonly T[],
  value: string
): value is T => values.some((candidate) => candidate === value);

const requireOneOf = <T extends string>(
  values: readonly T[],
  value: string,
  label: string
) => {
  if (!isOneOf(values, value)) {
    throw new RepositoryFailureError(
      "DATABASE",
      `The stored ${label} is unknown.`
    );
  }

  return value;
};

const toFile = (record: FileRecord) => ({
  declaredType: record.declaredType,
  fileName: record.fileName,
  id: record.id,
  ownerId: record.ownerId,
  ownerType: record.ownerType,
  scanStatus: requireOneOf(scanStatuses, record.scanStatus, "scan status"),
  sizeBytes: record.sizeBytes,
  storageKey: record.storageKey,
  type: requireOneOf(documentTypes, record.type, "document type"),
});

const asAppError = (cause: unknown, fallback: string) => {
  if (cause instanceof RepositoryFailureError) {
    return new AppError({ code: cause.code, message: cause.message });
  }

  return cause instanceof AppError ? cause : databaseError(fallback);
};

const activeMembership = async (
  db: Database,
  input: { companyId: string; userId: string }
) =>
  await db.companyMembership.findFirst({
    select: { id: true },
    where: {
      companyId: input.companyId,
      status: "active",
      userId: input.userId,
    },
  });

interface AccessInput {
  actorId: string;
  role: string;
  scopeId: string | null;
}

const accessForStudent = async (
  db: Database,
  input: AccessInput,
  file: PrivateFile,
  scope: string,
  denied: FileAccess
) => {
  const profile = await db.studentProfile.findUnique({
    select: { id: true },
    where: { userId: input.actorId },
  });

  if (!profile) {
    return denied;
  }

  if (file.ownerType === "student_profile") {
    return { allowed: file.ownerId === profile.id, file, scope };
  }

  if (file.ownerType === "placement") {
    const placement = await db.placement.findFirst({
      select: { id: true },
      where: { id: file.ownerId, profileId: profile.id },
    });

    return { allowed: placement !== null, file, scope };
  }

  return denied;
};

const accessForAdviser = async (
  db: Database,
  input: AccessInput,
  file: PrivateFile,
  scope: string,
  denied: FileAccess
) => {
  if (file.ownerType === "placement") {
    const placement = await db.placement.findFirst({
      select: { id: true },
      where: { adviserId: input.actorId, id: file.ownerId },
    });

    return { allowed: placement !== null, file, scope };
  }

  if (file.ownerType === "section_course") {
    const sectionCourse = await db.sectionCourse.findFirst({
      select: { id: true },
      where: { adviserId: input.actorId, id: file.ownerId },
    });

    return { allowed: sectionCourse !== null, file, scope };
  }

  return denied;
};

const accessForEmployer = async (
  db: Database,
  input: AccessInput,
  file: PrivateFile,
  documentId: string,
  scope: string,
  denied: FileAccess
) => {
  if (input.scopeId === null || input.scopeId.length === 0) {
    return denied;
  }

  const membership = await activeMembership(db, {
    companyId: input.scopeId,
    userId: input.actorId,
  });

  if (!membership) {
    return denied;
  }

  if (file.ownerType === "company") {
    return { allowed: file.ownerId === input.scopeId, file, scope };
  }

  const application = await db.application.findFirst({
    select: { id: true },
    where: {
      consentWithdrawnAt: null,
      OR: [
        { endorsementDocumentId: documentId },
        { resumeDocumentId: documentId },
      ],
      posting: { companyId: input.scopeId },
    },
  });

  return { allowed: application !== null, file, scope };
};

const accessForAuditor = async (
  db: Database,
  input: AccessInput,
  file: PrivateFile,
  documentId: string,
  scope: string
) => {
  const evidence = await db.recruitmentEvidence.findFirst({
    select: { documentId: true },
    where: {
      documentId,
      submission: {
        request: {
          conflicts: { none: { auditorId: input.actorId } },
          OR: [
            { auditorId: input.actorId },
            { auditorId: null, closedAt: null },
          ],
        },
      },
    },
  });

  return { allowed: evidence !== null, file, scope };
};

const accessFor = async (
  db: Database,
  input: AccessInput,
  file: PrivateFile,
  documentId: string
) => {
  const scope = file.ownerType;
  const denied: FileAccess = { allowed: false, file, scope };

  if (input.role === "student") {
    return await accessForStudent(db, input, file, scope, denied);
  }

  if (input.role === "adviser") {
    return await accessForAdviser(db, input, file, scope, denied);
  }

  if (input.role === "employer") {
    return await accessForEmployer(db, input, file, documentId, scope, denied);
  }

  if (input.role === "auditor" && file.ownerType === "company") {
    return await accessForAuditor(db, input, file, documentId, scope);
  }

  return denied;
};

export const createPrismaDocumentsRepository = (db: Database) =>
  ({
    createDocument: (input: DocumentUploadInput) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not record the file."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const ownerId = await getUploadOwner(tx, input);

            if (ownerId !== input.ownerId) {
              throw new RepositoryFailureError(
                "FORBIDDEN",
                "You cannot upload files for this record."
              );
            }

            const created = await tx.document.create({
              data: {
                declaredType: input.declaredType,
                detectedType: input.detectedType,
                fileName: input.fileName,
                ownerId: input.ownerId,
                ownerType: input.ownerType,
                scanStatus:
                  input.detectedType === null || input.detectedType.length === 0
                    ? "uploaded"
                    : "ready",
                sizeBytes: input.sizeBytes,
                storageKey: input.storageKey,
                type: input.type,
                uploadedById: input.actor.userId,
              },
              select: { id: true, scanStatus: true },
            });

            await appendAuditRow(tx, {
              action: "document.upload",
              actorId: input.actor.userId,
              actorRole: input.actor.role,
              metadata: { sizeBytes: input.sizeBytes, type: input.type },
              outcome: "done",
              targetId: created.id,
              targetType: "document",
            });

            return {
              id: created.id,
              scanStatus: created.scanStatus,
            };
          }),
      }),

    findFile: (id) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not read the file."),
        try: async () => {
          const record = await db.document.findUnique({
            select: fileSelect,
            where: { id },
          });

          return record ? toFile(record) : null;
        },
      }),

    resolveUploadOwner: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not check the upload scope."),
        try: async () => await getUploadOwner(db, input),
      }),

    resolveAccess: (input) =>
      Effect.tryPromise({
        catch: (cause) => asAppError(cause, "Could not check the file."),
        try: async () => {
          const record = await db.document.findUnique({
            select: fileSelect,
            where: { archivedAt: null, id: input.documentId },
          });

          if (!record) {
            return { allowed: false, file: null, scope: "none" };
          }

          return await accessFor(
            db,
            {
              actorId: input.actor.userId,
              role: input.actor.role,
              scopeId: input.actor.scopeId,
            },
            toFile(record),
            input.documentId
          );
        },
      }),
  }) satisfies DocumentsRepositoryContract;
