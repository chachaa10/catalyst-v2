import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  WarRepositoryContract,
  WarSubmitInput,
  WarSubmitResult,
} from "@core/modules/ojt-records/application/ports/war-repository";
import {
  dateOnlyToUtc,
  manilaDateOnly,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import {
  formatClockTime,
  minutesOfUtcDate,
} from "@core/modules/ojt-records/domain/time-record";
import { warStatusEditable } from "@core/modules/ojt-records/domain/war-report";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Predicate } from "effect";

import {
  idRowSchema,
  ownedPlacementRowSchema,
  warFileRecordSchema,
  warHistoryRowSchema,
  warJournalRowSchema,
  warPlacementRecordSchema,
  warReportRecordSchema,
  warTimeRecordRowSchema,
} from "./ojt-records-row-schemas";
import { asOjtRecordsError } from "./persistence-errors";

type TransactionClient = DatabaseClient;

const conflictError = ojtRecordsConflictError;
const notFoundError = ojtRecordsNotFoundError;
const validationError = ojtRecordsValidationError;

const runOnClient = async <A>(
  client: DatabaseClient,
  run: (tx: DatabaseClient) => Promise<A>
) => await run(client);

const requireBigInt = (value: string, reason: OjtRecordsValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const fileSelect = {
  checksumSha256: true,
  id: true,
  originalFilename: true,
  sizeBytes: true,
  slug: true,
} as const;

interface FileRecord {
  checksumSha256: string | null;
  id: bigint;
  originalFilename: string;
  sizeBytes: bigint;
  slug: string;
}

const fileRefOf = (rowInput: FileRecord | null | undefined) => {
  if (rowInput === null || rowInput === undefined) {
    return null;
  }

  const row = decodeRow(warFileRecordSchema, rowInput);

  return {
    checksumSha256: row.checksumSha256,
    documentId: row.slug,
    fileName: row.originalFilename,
    sizeBytes: Number(row.sizeBytes),
  };
};

const reportSelect = {
  createdAt: true,
  id: true,
  reviewFeedback: true,
  reviewedAt: true,
  reviewedBy: { select: { name: true } },
  slug: true,
  status: true,
  submittedAt: true,
  summary: true,
  supportingFile: { select: fileSelect },
  updatedAt: true,
  weekEndDate: true,
  weekStartDate: true,
} as const;

interface ReportRecord {
  createdAt: Date;
  id: bigint;
  reviewFeedback: string | null;
  reviewedAt: Date | null;
  reviewedBy: { name: string | null } | null;
  slug: string;
  status: string;
  submittedAt: Date | null;
  summary: string;
  supportingFile: FileRecord | null;
  updatedAt: Date;
  weekEndDate: Date;
  weekStartDate: Date;
}

const reportOf = (rowInput: ReportRecord) => {
  const row = decodeRow(warReportRecordSchema, rowInput);

  return {
    createdAt: row.createdAt.toISOString(),
    id: String(row.id),
    reviewFeedback: row.reviewFeedback,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedByName: row.reviewedBy?.name ?? null,
    slug: row.slug,
    status: row.status,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    summary: row.summary,
    supportingFile: fileRefOf(row.supportingFile),
    updatedAt: row.updatedAt.toISOString(),
    weekEnd: utcToDateOnly(row.weekEndDate),
    weekStart: utcToDateOnly(row.weekStartDate),
  };
};

const placementSelect = {
  adviser: { select: { name: true } },
  company: { select: { registeredName: true } },
  completedAt: true,
  confirmedAt: true,
  endedAt: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  positionTitle: true,
  program: {
    select: {
      abbreviation: true,
      institution: { select: { name: true } },
      name: true,
    },
  },
  schedule: true,
  section: { select: { generatedName: true } },
  status: true,
  student: {
    select: {
      name: true,
      studentProfile: { select: { studentId: true } },
    },
  },
  studentId: true,
  supervisorName: true,
  slug: true,
} as const;

interface PlacementRecord {
  adviser: { name: string | null } | null;
  company: { registeredName: string };
  completedAt: Date | null;
  confirmedAt: Date;
  endedAt: Date | null;
  id: bigint;
  officialCompletionDate: Date | null;
  officialStartDate: Date | null;
  positionTitle: string;
  program: {
    abbreviation: string;
    institution: { name: string };
    name: string;
  };
  schedule: string | null;
  section: { generatedName: string } | null;
  status: string;
  student: {
    name: string;
    studentProfile: { studentId: string } | null;
  };
  studentId: bigint;
  supervisorName: string | null;
  slug: string;
}

const endedOnFor = (row: {
  completedAt: Date | null;
  endedAt: Date | null;
  status: string;
}) => {
  if (
    row.status !== "completed" &&
    row.status !== "terminated" &&
    row.status !== "cancelled"
  ) {
    return null;
  }

  const ended = row.completedAt ?? row.endedAt;

  return ended === null ? null : manilaDateOnly(ended);
};

const placementOf = (rowInput: PlacementRecord) => {
  const row = decodeRow(warPlacementRecordSchema, rowInput);

  return {
    adviserName: row.adviser?.name ?? null,
    companyName: row.company.registeredName,
    confirmedAt: row.confirmedAt.toISOString(),
    endedOn: endedOnFor(row),
    id: row.slug,
    institutionName: row.program.institution.name,
    officialCompletionDate:
      row.officialCompletionDate === null
        ? null
        : utcToDateOnly(row.officialCompletionDate),
    officialStartDate:
      row.officialStartDate === null
        ? null
        : utcToDateOnly(row.officialStartDate),
    positionTitle: row.positionTitle,
    programCode: row.program.abbreviation,
    programName: row.program.name,
    schedule: row.schedule,
    sectionName: row.section?.generatedName ?? "",
    status: row.status,
    studentId: String(row.studentId),
    studentName: row.student.name,
    studentNumber: row.student.studentProfile?.studentId ?? "",
    supervisorName: row.supervisorName,
  };
};

const placementIdFor = async (
  client: TransactionClient | Database,
  placementSlug: string
) => {
  const row = await client.placement.findUnique({
    select: { id: true },
    where: { slug: placementSlug },
  });

  if (row === null) {
    throw notFoundError("placement");
  }

  return decodeRow(idRowSchema, row).id;
};

const ownedPlacementFor = async (
  tx: TransactionClient,
  actorId: string,
  placementSlug: string
) => {
  const studentId = requireBigInt(actorId, "student_record_missing");

  const row = await tx.placement.findFirst({
    select: {
      id: true,
      officialCompletionDate: true,
      officialStartDate: true,
      slug: true,
      status: true,
      studentId: true,
    },
    where: { slug: placementSlug, studentId },
  });

  if (row === null) {
    throw notFoundError("placement");
  }

  return decodeRow(ownedPlacementRowSchema, row);
};

const activePlacementFor = async (
  tx: TransactionClient,
  actorId: string,
  placementSlug: string
) => {
  const placement = await ownedPlacementFor(tx, actorId, placementSlug);

  if (placement.status !== "active") {
    throw conflictError("war_placement_not_active");
  }

  return placement;
};

const timeRecordRowOf = (rowInput: {
  breakMinutes: number;
  renderedMinutes: number | null;
  slug: string;
  status: string;
  timeIn: Date;
  timeOut: Date;
  workDate: Date;
}) => {
  const row = decodeRow(warTimeRecordRowSchema, rowInput);

  return {
    breakMinutes: row.breakMinutes,
    renderedMinutes: row.renderedMinutes ?? 0,
    slug: row.slug,
    status: row.status,
    timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
    timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
    workDate: utcToDateOnly(row.workDate),
  };
};

const metaObject = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value) || Array.isArray(value)) {
    return {} satisfies Prisma.JsonObject;
  }

  return value satisfies Prisma.JsonObject;
};

const metaText = (meta: Prisma.JsonObject, key: string) => {
  const value = meta[key];

  return Predicate.isString(value) ? value : null;
};

const metaNumber = (meta: Prisma.JsonObject, key: string) => {
  const value = meta[key];

  return Predicate.isNumber(value) && Number.isFinite(value) ? value : null;
};

const metaDays = (meta: Prisma.JsonObject, key: string) => {
  const value = meta[key];

  return Array.isArray(value)
    ? value.filter((item): item is string => Predicate.isString(item))
    : [];
};

const historyRowOf = (rowInput: {
  action: string;
  actor: { name: string | null } | null;
  actorRole: string | null;
  createdAt: Date;
  entitySlug: string | null;
  id: bigint;
  newValues: Prisma.JsonValue;
  reason: string | null;
}) => {
  const row = decodeRow(warHistoryRowSchema, rowInput);
  const meta = metaObject(row.newValues ?? {});

  return {
    action: row.action,
    actorName: row.actor?.name ?? null,
    actorRole: row.actorRole,
    changedDays: metaDays(meta, "changedDays"),
    contentSha256: metaText(meta, "contentHash"),
    createdAt: row.createdAt.toISOString(),
    documentId: metaText(meta, "fileDocumentId"),
    fileName: metaText(meta, "fileName"),
    id: String(row.id),
    outcome: metaText(meta, "outcome") ?? "done",
    reason: row.reason,
    recordedMinutes: metaNumber(meta, "recordedMinutes"),
    revision: metaNumber(meta, "revision"),
  };
};

const submissionRevisionFor = async (
  tx: TransactionClient,
  existing: { slug: string; submittedAt: Date | null } | null
) => {
  const priorSubmits =
    existing === null
      ? 0
      : await tx.auditLog.count({
          where: {
            action: "weekly_report.submit",
            entitySlug: existing.slug,
            entityType: "weekly_report",
          },
        });

  const submitted =
    existing?.submittedAt !== null && existing?.submittedAt !== undefined;

  return (submitted ? Math.max(1, priorSubmits) : priorSubmits) + 1;
};

const saveSubmittedReport = async (
  tx: TransactionClient,
  input: WarSubmitInput,
  placementId: bigint,
  actorId: bigint,
  createdFileId: bigint,
  existingId: bigint | null,
  now: Date,
  weekStartDate: Date,
  weekEndDate: Date
) => {
  const savedRow =
    existingId === null
      ? await tx.weeklyReport.create({
          data: {
            placementId,
            slug: randomUUID(),
            status: "submitted",
            studentId: actorId,
            submittedAt: now,
            summary: input.summary,
            supportingFileId: createdFileId,
            weekEndDate,
            weekStartDate,
          },
          select: reportSelect,
        })
      : await tx.weeklyReport.update({
          data: {
            reviewFeedback: null,
            reviewedAt: null,
            reviewedById: null,
            status: "submitted",
            submittedAt: now,
            summary: input.summary,
            supportingFileId: createdFileId,
            weekEndDate,
          },
          select: reportSelect,
          where: { id: existingId },
        });

  return decodeRow(warReportRecordSchema, savedRow);
};

const buildPrismaWarRepository = (db: Database) => {
  const repository: WarRepositoryContract = {
    listJournalEntries: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_journal_notes"),
        try: async () => {
          const placementId = await placementIdFor(db, input.placementId);

          const rows = await db.dailyJournal.findMany({
            orderBy: { journalDate: "asc" },
            select: {
              accomplishments: true,
              journalDate: true,
              slug: true,
              updatedAt: true,
            },
            where: {
              deletedAt: null,
              journalDate: {
                gte: dateOnlyToUtc(input.weekStart),
                lte: dateOnlyToUtc(input.weekEnd),
              },
              placementId,
            },
          });

          return rows.map((rowInput) => {
            const row = decodeRow(warJournalRowSchema, rowInput);

            return {
              body: row.accomplishments,
              entryDate: utcToDateOnly(row.journalDate),
              id: row.slug,
              updatedAt: row.updatedAt.toISOString(),
            };
          });
        },
      }),

    listReportHistory: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_report_history"),
        try: async () => {
          const rows = await db.auditLog.findMany({
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: {
              action: true,
              actor: { select: { name: true } },
              actorRole: true,
              createdAt: true,
              entitySlug: true,
              id: true,
              newValues: true,
              reason: true,
            },
            where: {
              action: { startsWith: "weekly_report." },
              entitySlug: input.reportSlug,
              entityType: "weekly_report",
            },
          });

          return rows.map(historyRowOf);
        },
      }),

    listReports: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_weekly_reports"),
        try: async () => {
          const placementId = await placementIdFor(db, input.placementId);

          const rows = await db.weeklyReport.findMany({
            orderBy: { weekStartDate: "asc" },
            select: reportSelect,
            where: { placementId },
          });

          return rows.map(reportOf);
        },
      }),

    listTimeRecords: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_time_records"),
        try: async () => {
          const placementId = await placementIdFor(db, input.placementId);
          const range: Prisma.DateTimeFilter = {};

          if (
            input.weekStart !== undefined &&
            input.weekStart !== null &&
            input.weekStart.length > 0
          ) {
            range.gte = dateOnlyToUtc(input.weekStart);
          }

          if (
            input.weekEnd !== undefined &&
            input.weekEnd !== null &&
            input.weekEnd.length > 0
          ) {
            range.lte = dateOnlyToUtc(input.weekEnd);
          }

          const where: Prisma.TimeRecordWhereInput = {
            placementId,
            status: { not: "voided" },
          };

          if (Object.keys(range).length > 0) {
            where.workDate = range;
          }

          const rows = await db.timeRecord.findMany({
            orderBy: [{ workDate: "asc" }, { timeIn: "asc" }],
            select: {
              breakMinutes: true,
              renderedMinutes: true,
              slug: true,
              status: true,
              timeIn: true,
              timeOut: true,
              workDate: true,
            },
            where,
          });

          return rows.map(timeRecordRowOf);
        },
      }),

    readPlacementContext: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_placement"),
        try: async () => {
          const studentId = requireBigInt(
            input.actorId,
            "student_record_missing"
          );

          const row = await db.placement.findFirst({
            orderBy: { confirmedAt: "desc" },
            select: placementSelect,
            where: { studentId },
          });

          return row === null ? null : placementOf(row);
        },
      }),

    readReport: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_weekly_report"),
        try: async () => {
          const placementId = await placementIdFor(db, input.placementId);

          const row = await db.weeklyReport.findUnique({
            select: reportSelect,
            where: {
              placementId_weekStartDate: {
                placementId,
                weekStartDate: dateOnlyToUtc(input.weekStart),
              },
            },
          });

          return row === null ? null : reportOf(row);
        },
      }),

    saveDraft: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "save_report_draft"),
        try: async () =>
          await runOnClient(db, async (tx) => {
            const actorId = requireBigInt(
              input.actorId,
              "student_record_missing"
            );

            const placement = await activePlacementFor(
              tx,
              input.actorId,
              input.placementId
            );

            const weekStartDate = dateOnlyToUtc(input.weekStart);
            const weekEndDate = dateOnlyToUtc(input.weekEnd);

            const existingRow = await tx.weeklyReport.findUnique({
              select: reportSelect,
              where: {
                placementId_weekStartDate: {
                  placementId: placement.id,
                  weekStartDate,
                },
              },
            });

            const existing =
              existingRow === null
                ? null
                : decodeRow(warReportRecordSchema, existingRow);

            if (existing !== null && !warStatusEditable(existing.status)) {
              throw conflictError("war_report_locked", {
                status: existing.status,
              });
            }

            const savedRow =
              existing === null
                ? await tx.weeklyReport.create({
                    data: {
                      placementId: placement.id,
                      slug: randomUUID(),
                      status: "draft",
                      studentId: actorId,
                      summary: input.summary,
                      weekEndDate,
                      weekStartDate,
                    },
                    select: reportSelect,
                  })
                : await tx.weeklyReport.update({
                    data: { summary: input.summary, weekEndDate },
                    select: reportSelect,
                    where: { id: existing.id },
                  });

            const saved = decodeRow(warReportRecordSchema, savedRow);

            await appendAuditRow(tx, {
              action: "weekly_report.draft_save",
              actorId: input.actorId,
              actorRole: "student",
              metadata: {
                changedDays: [...input.changedDates],
                weekStart: input.weekStart,
              },
              outcome: "done",
              targetId: saved.slug,
              targetType: "weekly_report",
            });

            return {
              created: existing === null,
              report: reportOf(saved),
            };
          }),
      }),

    submitReport: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "submit_signed_report"),
        try: async () =>
          await runOnClient(db, async (tx) => {
            const actorId = requireBigInt(
              input.actorId,
              "student_record_missing"
            );

            const placement = await activePlacementFor(
              tx,
              input.actorId,
              input.placementId
            );

            const weekStartDate = dateOnlyToUtc(input.weekStart);
            const weekEndDate = dateOnlyToUtc(input.weekEnd);

            const existingRow = await tx.weeklyReport.findUnique({
              select: reportSelect,
              where: {
                placementId_weekStartDate: {
                  placementId: placement.id,
                  weekStartDate,
                },
              },
            });

            const existing =
              existingRow === null
                ? null
                : decodeRow(warReportRecordSchema, existingRow);

            if (existing !== null && !warStatusEditable(existing.status)) {
              throw conflictError("war_report_locked", {
                status: existing.status,
              });
            }

            const createdFileRow = await tx.file.create({
              data: {
                checksumSha256: input.checksumSha256,
                mimeType: input.mimeType,
                originalFilename: input.fileName,
                scanStatus: "pending",
                sizeBytes: BigInt(input.sizeBytes),
                slug: randomUUID(),
                storageKey: input.storageKey,
                uploadedById: actorId,
                visibility: "private",
              },
              select: fileSelect,
            });

            const createdFile = decodeRow(warFileRecordSchema, createdFileRow);

            const previousFile = fileRefOf(existing?.supportingFile);
            const revision = await submissionRevisionFor(tx, existing);
            const existingId = existing?.id ?? null;
            const now = new Date();

            const saved = await saveSubmittedReport(
              tx,
              input,
              placement.id,
              actorId,
              createdFile.id,
              existingId,
              now,
              weekStartDate,
              weekEndDate
            );

            await appendAuditRow(tx, {
              action: "document.upload",
              actorId: input.actorId,
              actorRole: "student",
              metadata: {
                sizeBytes: input.sizeBytes,
                type: "weekly_report",
              },
              outcome: "done",
              targetId: createdFile.slug,
              targetType: "file",
            });
            await appendAuditRow(tx, {
              action: "weekly_report.submit",
              actorId: input.actorId,
              actorRole: "student",
              metadata: {
                checksumSha256: input.checksumSha256,
                contentHash: input.contentHash,
                fileName: input.fileName,
                fileDocumentId: createdFile.slug,
                revision,
                sizeBytes: input.sizeBytes,
              },
              outcome: "done",
              targetId: saved.slug,
              targetType: "weekly_report",
            });

            return {
              created: existing === null,
              file: {
                checksumSha256: createdFile.checksumSha256,
                documentId: createdFile.slug,
                fileName: createdFile.originalFilename,
                sizeBytes: Number(createdFile.sizeBytes),
              },
              previousFile,
              report: reportOf(saved),
              revision,
            } satisfies WarSubmitResult;
          }),
      }),
  };

  return repository;
};

export const createPrismaWarRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWarRepository);
