import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  databaseError,
  validationError,
} from "../../../shared/errors";
import type {
  DocumentUploadInput,
  DocumentsRepositoryShape,
  FileAccess,
  PrivateFile,
} from "../application/ports/documents-repository";
import type { DocumentType, ScanStatus } from "../domain/file-policy";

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

const toFile = (record: FileRecord): PrivateFile => ({
  declaredType: record.declaredType,
  fileName: record.fileName,
  id: record.id,
  ownerId: record.ownerId,
  ownerType: record.ownerType,
  scanStatus: record.scanStatus as ScanStatus,
  sizeBytes: record.sizeBytes,
  storageKey: record.storageKey,
  type: record.type as DocumentType,
});

/** A thrown AppError keeps its code. Any other cause is a database failure. */
const asAppError = (cause: unknown, fallback: string): AppError =>
  cause instanceof AppError ? cause : databaseError(fallback);

const activeMembership = (
  db: Database,
  input: { companyId: string; userId: string }
) =>
  db.companyMembership.findFirst({
    select: { id: true },
    where: {
      companyId: input.companyId,
      status: "active",
      userId: input.userId,
    },
  });

/**
 * The record scope for one file.
 * The absolute blocks hold here: an auditor reads no student record, an adviser
 * reads no company registration evidence, the admin reads no routine OJT file,
 * and a student reads no other student.
 */
const accessFor = async (
  db: Database,
  input: { actorId: string; role: string; scopeId: string | null },
  file: PrivateFile,
  documentId: string
): Promise<FileAccess> => {
  const scope = file.ownerType;
  const denied: FileAccess = { allowed: false, file, scope };
  if (input.role === "student") {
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
  }
  if (input.role === "adviser") {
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
  }
  if (input.role === "employer") {
    if (!input.scopeId) {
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
        OR: [
          { endorsementDocumentId: documentId },
          { resumeDocumentId: documentId },
        ],
        posting: { companyId: input.scopeId },
      },
    });
    return { allowed: application !== null, file, scope };
  }
  if (input.role === "auditor") {
    const evidence = await db.recruitmentEvidence.findFirst({
      select: {
        submission: {
          select: { request: { select: { conflicts: true, id: true } } },
        },
      },
      where: { documentId },
    });
    const request = evidence?.submission.request;
    const conflicted = request?.conflicts.some(
      (row) => row.auditorId === input.actorId
    );
    return { allowed: Boolean(request) && !conflicted, file, scope };
  }
  if (input.role === "admin") {
    return { allowed: file.ownerType === "company", file, scope };
  }
  return denied;
};

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

/** The record that owns the file must exist. */
const ownerExists = async (
  client: TransactionClient,
  ownerId: string,
  ownerType: string
): Promise<boolean> => {
  const where = { id: ownerId };
  if (ownerType === "student_profile") {
    return (await client.studentProfile.count({ where })) > 0;
  }
  if (ownerType === "company") {
    return (await client.company.count({ where })) > 0;
  }
  if (ownerType === "placement") {
    return (await client.placement.count({ where })) > 0;
  }
  return false;
};

export const createPrismaDocumentsRepository = (
  db: Database
): DocumentsRepositoryShape => ({
  createDocument: (input: DocumentUploadInput) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not record the file."),
      try: () =>
        db.$transaction(async (tx) => {
          if (!(await ownerExists(tx, input.ownerId, input.ownerType))) {
            throw validationError("The file record is unknown.");
          }
          const created = await tx.document.create({
            data: {
              declaredType: input.declaredType,
              fileName: input.fileName,
              ownerId: input.ownerId,
              ownerType: input.ownerType,
              sizeBytes: input.sizeBytes,
              storageKey: input.storageKey,
              type: input.type,
              uploadedById: input.actorId,
            },
            select: { id: true, scanStatus: true },
          });
          return {
            id: created.id,
            scanStatus: created.scanStatus as ScanStatus,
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

  resolveAccess: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not check the file."),
      try: async () => {
        const record = await db.document.findUnique({
          select: fileSelect,
          where: { id: input.documentId },
        });
        if (!record) {
          return { allowed: false, file: null, scope: "none" };
        }
        return accessFor(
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
});
