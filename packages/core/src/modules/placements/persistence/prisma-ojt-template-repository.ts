import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import {
  AppError,
  databaseError,
  notFoundError,
  validationError,
} from "../../../shared/errors";
import { appendAuditRow } from "../../audit/audit.public";
import type {
  OjtTemplateFile,
  OjtTemplateRepositoryShape,
  OjtTemplateRow,
} from "../application/ports/ojt-template-repository";
import type { OjtTemplateKind } from "../domain/ojt-template";
import { nextTemplateVersion } from "../domain/ojt-template";

const asAppError = (cause: unknown, fallback: string): AppError => {
  if (cause instanceof AppError) {
    return cause;
  }
  const detail = cause instanceof Error ? cause.message : "";
  return databaseError(detail.length > 0 ? `${fallback} ${detail}` : fallback);
};

const rowSelect = {
  document: { select: { fileName: true, id: true, sizeBytes: true } },
  instructions: true,
  kind: true,
  publishedAt: true,
  version: true,
} as const;

const fileSelect = {
  document: {
    select: {
      declaredType: true,
      fileName: true,
      id: true,
      scanStatus: true,
      sizeBytes: true,
      storageKey: true,
    },
  },
  instructions: true,
  kind: true,
  publishedAt: true,
  version: true,
} as const;

interface RowRecord {
  document: { fileName: string; id: string; sizeBytes: number };
  instructions: string;
  kind: string;
  publishedAt: Date;
  version: number;
}

interface FileRecord {
  document: {
    declaredType: string;
    fileName: string;
    id: string;
    scanStatus: string;
    sizeBytes: number;
    storageKey: string;
  };
  instructions: string;
  kind: string;
  publishedAt: Date;
  version: number;
}

const toRow = (record: RowRecord): OjtTemplateRow => ({
  document: {
    documentId: record.document.id,
    fileName: record.document.fileName,
    sizeBytes: record.document.sizeBytes,
  },
  instructions: record.instructions,
  kind: record.kind as OjtTemplateKind,
  publishedAt: record.publishedAt.toISOString(),
  version: record.version,
});

const toFile = (record: FileRecord): OjtTemplateFile => ({
  ...toRow(record),
  declaredType: record.document.declaredType,
  documentId: record.document.id,
  scanStatus: record.document.scanStatus,
  storageKey: record.document.storageKey,
});

export const createPrismaOjtTemplateRepository = (
  db: Database
): OjtTemplateRepositoryShape => ({
  findCurrentTemplate: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the template."),
      try: async () => {
        if (input.sectionCourseIds.length === 0) {
          return null;
        }
        const record = await db.ojtTemplate.findFirst({
          orderBy: { publishedAt: "desc" },
          select: fileSelect,
          where: {
            kind: input.kind,
            retiredAt: null,
            sectionCourseId: { in: [...input.sectionCourseIds] },
          },
        });
        return record ? toFile(record) : null;
      },
    }),

  listCurrentTemplates: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not read the templates."),
      try: async () => {
        if (input.sectionCourseIds.length === 0) {
          return [];
        }
        const records = await db.ojtTemplate.findMany({
          orderBy: { kind: "asc" },
          select: rowSelect,
          where: {
            retiredAt: null,
            sectionCourseId: { in: [...input.sectionCourseIds] },
          },
        });
        return records.map(toRow);
      },
    }),

  publishTemplate: (input) =>
    Effect.tryPromise({
      catch: (cause) => asAppError(cause, "Could not publish the template."),
      try: () =>
        db.$transaction(async (tx) => {
          const sectionCourse = await tx.sectionCourse.findUnique({
            select: { adviserId: true, id: true },
            where: { id: input.sectionCourseId },
          });
          if (!sectionCourse || sectionCourse.adviserId !== input.actorId) {
            throw notFoundError("Section course not found.");
          }
          const document = await tx.document.findUnique({
            select: {
              ownerId: true,
              ownerType: true,
              scanStatus: true,
              type: true,
            },
            where: { id: input.documentId },
          });
          if (!document) {
            throw validationError("Choose the template file again.");
          }
          if (
            document.ownerType !== "section_course" ||
            document.ownerId !== sectionCourse.id
          ) {
            throw validationError(
              "The template file must belong to the section course."
            );
          }
          if (document.type !== "ojt_template") {
            throw validationError("The file must hold a school template.");
          }
          if (document.scanStatus !== "ready") {
            throw validationError("The template file is not ready.");
          }
          const current = await tx.ojtTemplate.findFirst({
            orderBy: { version: "desc" },
            select: { id: true, version: true },
            where: { kind: input.kind, sectionCourseId: sectionCourse.id },
          });
          const now = new Date();
          if (current) {
            // The previous version retires. It never reaches a list or a download.
            await tx.ojtTemplate.update({
              data: { retiredAt: now },
              where: { id: current.id },
            });
          }
          const created = await tx.ojtTemplate.create({
            data: {
              documentId: input.documentId,
              instructions: input.instructions,
              kind: input.kind,
              publishedById: input.actorId,
              sectionCourseId: sectionCourse.id,
              version: nextTemplateVersion(current?.version ?? null),
            },
            select: rowSelect,
          });
          await appendAuditRow(tx, {
            action: "ojt_template.publish",
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: {
              kind: input.kind,
              previousVersion: current?.version ?? null,
              version: created.version,
            },
            outcome: "done",
            targetId: created.document.id,
            targetType: "document",
          });
          return toRow(created);
        }),
    }),

  scopedSectionCourseIds: (input) =>
    Effect.tryPromise({
      catch: (cause) =>
        asAppError(cause, "Could not read the section courses."),
      try: async () => {
        if (input.role === "adviser") {
          const rows = await db.sectionCourse.findMany({
            select: { id: true },
            where: { adviserId: input.userId },
          });
          return rows.map((row) => row.id);
        }
        const rows = await db.courseEnrollment.findMany({
          select: { sectionCourseId: true },
          where: { profile: { userId: input.userId }, status: "active" },
        });
        return rows.map((row) => row.sectionCourseId);
      },
    }),
});
