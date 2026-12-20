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
  WarHistoryEntry,
  WarJournalEntry,
  WarFileRef,
  WarPlacementContext,
  WarReportRecord,
  WarRepositoryContract,
  WarSubmitInput,
  WarSubmitResult,
  WarTimeRecordRow,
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
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Schema } from "effect";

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

const fileRefFromRecord = (row: FileRecord) =>
  ({
    checksumSha256: row.checksumSha256,
    documentId: row.slug,
    fileName: row.originalFilename,
    sizeBytes: Number(row.sizeBytes),
  }) satisfies WarFileRef;

const fileRefOf = (row: FileRecord | null | undefined) =>
  row === null || row === undefined ? null : fileRefFromRecord(row);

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

const reportOf = (row: ReportRecord) =>
  ({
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
  }) satisfies WarReportRecord;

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

const endedOnFor = (row: PlacementRecord) => {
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

const placementOf = (row: PlacementRecord) =>
  ({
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
  }) satisfies WarPlacementContext;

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

  return row.id;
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

  return row;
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

const timeRecordRowOf = (row: {
  breakMinutes: number;
  renderedMinutes: number | null;
  slug: string;
  status: string;
  timeIn: Date;
  timeOut: Date;
  workDate: Date;
}) =>
  ({
    breakMinutes: row.breakMinutes,
    renderedMinutes: row.renderedMinutes ?? 0,
    slug: row.slug,
    status: row.status,
    timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
    timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
    workDate: utcToDateOnly(row.workDate),
  }) satisfies WarTimeRecordRow;

const warHistoryMetaSchema = Schema.Struct({
  changedDays: Schema.optional(Schema.Array(Schema.String)),
  contentHash: Schema.optional(Schema.String),
  fileDocumentId: Schema.optional(Schema.String),
  fileName: Schema.optional(Schema.String),
  outcome: Schema.optional(Schema.String),
  recordedMinutes: Schema.optional(Schema.Finite),
  revision: Schema.optional(Schema.Finite),
});

type WarHistoryMeta = Schema.Schema.Type<typeof warHistoryMetaSchema>;

const emptyWarHistoryMeta: WarHistoryMeta = {};

const historyRowOf = (row: {
  action: string;
  actor: { name: string | null } | null;
  actorRole: string | null;
  createdAt: Date;
  entitySlug: string | null;
  id: bigint;
  newValues: Prisma.JsonValue;
  reason: string | null;
}) => {
  const parsed = Schema.decodeUnknownOption(warHistoryMetaSchema)(
    row.newValues
  );

  const meta: WarHistoryMeta = Option.isSome(parsed)
    ? parsed.value
    : emptyWarHistoryMeta;

  return {
    action: row.action,
    actorName: row.actor?.name ?? null,
    actorRole: row.actorRole,
    changedDays: meta.changedDays ?? [],
    contentSha256: meta.contentHash ?? null,
    createdAt: row.createdAt.toISOString(),
    documentId: meta.fileDocumentId ?? null,
    fileName: meta.fileName ?? null,
    id: String(row.id),
    outcome: meta.outcome ?? "done",
    reason: row.reason,
    recordedMinutes: meta.recordedMinutes ?? null,
    revision: meta.revision ?? null,
  } satisfies WarHistoryEntry;
};

const revisionFor = (existing: ReportRecord | null, priorSubmits: number) => {
  const base =
    existing === null || existing.submittedAt === null
      ? priorSubmits
      : Math.max(1, priorSubmits);

  return base + 1;
};

const writeSubmittedReport = async (
  tx: DatabaseClient,
  input: WarSubmitInput,
  existing: ReportRecord | null,
  placementId: bigint,
  studentId: bigint,
  supportingFileId: bigint,
  weekStartDate: Date,
  weekEndDate: Date,
  submittedAt: Date
) => {
  if (existing === null) {
    return await tx.weeklyReport.create({
      data: {
        placementId,
        slug: randomUUID(),
        status: "submitted",
        studentId,
        submittedAt,
        summary: input.summary,
        supportingFileId,
        weekEndDate,
        weekStartDate,
      },
      select: reportSelect,
    });
  }

  return await tx.weeklyReport.update({
    data: {
      reviewFeedback: null,
      reviewedAt: null,
      reviewedById: null,
      status: "submitted",
      submittedAt,
      summary: input.summary,
      supportingFileId,
      weekEndDate,
    },
    select: reportSelect,
    where: { id: existing.id },
  });
};

const submitReportOnClient = async (
  tx: DatabaseClient,
  input: WarSubmitInput
) => {
  const actorId = requireBigInt(input.actorId, "student_record_missing");

  const placement = await activePlacementFor(
    tx,
    input.actorId,
    input.placementId
  );

  const weekStartDate = dateOnlyToUtc(input.weekStart);
  const weekEndDate = dateOnlyToUtc(input.weekEnd);

  const existing = await tx.weeklyReport.findUnique({
    select: reportSelect,
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate,
      },
    },
  });

  if (existing !== null && !warStatusEditable(existing.status)) {
    throw conflictError("war_report_locked", {
      status: existing.status,
    });
  }

  const createdFile = await tx.file.create({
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

  const previousFile = fileRefOf(existing?.supportingFile);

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

  const revision = revisionFor(existing, priorSubmits);
  const now = new Date();

  const saved = await writeSubmittedReport(
    tx,
    input,
    existing,
    placement.id,
    actorId,
    createdFile.id,
    weekStartDate,
    weekEndDate,
    now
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
    file: fileRefFromRecord(createdFile),
    previousFile,
    report: reportOf(saved),
    revision,
  } satisfies WarSubmitResult;
};

const buildPrismaWarRepository = (db: Database) =>
  ({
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

          return rows.map(
            (row) =>
              ({
                body: row.accomplishments,
                entryDate: utcToDateOnly(row.journalDate),
                id: row.slug,
                updatedAt: row.updatedAt.toISOString(),
              }) satisfies WarJournalEntry
          );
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

          const timeRecordWhere: Prisma.TimeRecordWhereInput = {
            placementId,
            status: { not: "voided" },
          };

          if (Object.keys(range).length > 0) {
            timeRecordWhere.workDate = range;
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
            where: timeRecordWhere,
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

            const existing = await tx.weeklyReport.findUnique({
              select: reportSelect,
              where: {
                placementId_weekStartDate: {
                  placementId: placement.id,
                  weekStartDate,
                },
              },
            });

            if (existing !== null && !warStatusEditable(existing.status)) {
              throw conflictError("war_report_locked", {
                status: existing.status,
              });
            }

            const saved =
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
          await runOnClient(
            db,
            async (tx) => await submitReportOnClient(tx, input)
          ),
      }),
  }) satisfies WarRepositoryContract;

export const createPrismaWarRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWarRepository);
