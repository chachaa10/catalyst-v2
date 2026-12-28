import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type { RecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import { createRecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import type {
  WarRepositoryContract,
  WarStructuredSnapshot,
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
import {
  decodeWarDayStatuses,
  decodeWarDayStatusesJson,
  warStatusEditable,
} from "@core/modules/ojt-records/domain/war-report";
import type { WarDayStatusMap } from "@core/modules/ojt-records/domain/war-report";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Predicate, Result } from "effect";

import {
  idRowSchema,
  ownedPlacementRowSchema,
  warFileRecordSchema,
  warHistoryRowSchema,
  warJournalRowSchema,
  warPlacementRecordSchema,
  warReportRecordSchema,
  warTemplateRowSchema,
  warTimeRecordRowSchema,
  warVersionLookupRowSchema,
} from "./ojt-records-row-schemas";
import { asOjtRecordsError } from "./persistence-errors";
import { assertRecordingAllowedOnDates } from "./work-record-guards";

type TransactionClient = DatabaseClient;

const conflictError = ojtRecordsConflictError;
const notFoundError = ojtRecordsNotFoundError;
const validationError = ojtRecordsValidationError;

type OjtRecordsDatabaseReason = Parameters<typeof asOjtRecordsError>[1];

const decode = <A>(
  reason: OjtRecordsDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asOjtRecordsError(cause, reason));

const dbResultCall = <A>(
  reason: OjtRecordsDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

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
    return Result.succeed(null);
  }

  return Result.map(decodeRowResult(warFileRecordSchema, rowInput), (row) => ({
    checksumSha256: row.checksumSha256,
    documentId: row.slug,
    fileName: row.originalFilename,
    sizeBytes: Number(row.sizeBytes),
  }));
};

const reportSelect = {
  createdAt: true,
  dayStatuses: true,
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
  dayStatuses: unknown;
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

const reportOf = (rowInput: ReportRecord) =>
  Result.flatMap(decodeRowResult(warReportRecordSchema, rowInput), (row) =>
    Result.map(fileRefOf(row.supportingFile), (supportingFile) => ({
      createdAt: row.createdAt.toISOString(),
      dayStatuses: decodeWarDayStatuses(row.dayStatuses),
      id: String(row.id),
      reviewFeedback: row.reviewFeedback,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewedByName: row.reviewedBy?.name ?? null,
      slug: row.slug,
      status: row.status,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      summary: row.summary,
      supportingFile,
      updatedAt: row.updatedAt.toISOString(),
      weekEnd: utcToDateOnly(row.weekEndDate),
      weekStart: utcToDateOnly(row.weekStartDate),
    }))
  );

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

const placementOf = (rowInput: PlacementRecord) =>
  Result.map(decodeRowResult(warPlacementRecordSchema, rowInput), (row) => ({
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
  }));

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

  const decoded = decodeRowResult(idRowSchema, row);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success.id);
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
      programId: true,
      sectionId: true,
      slug: true,
      status: true,
      studentId: true,
    },
    where: { slug: placementSlug, studentId },
  });

  if (row === null) {
    throw notFoundError("placement");
  }

  const decoded = decodeRowResult(ownedPlacementRowSchema, row);

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  return Result.succeed(decoded.success);
};

const activePlacementFor = async (
  tx: TransactionClient,
  actorId: string,
  placementSlug: string
) => {
  const placementResult = await ownedPlacementFor(tx, actorId, placementSlug);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  if (
    placementResult.success.status === "completed" ||
    placementResult.success.status === "cancelled" ||
    placementResult.success.status === "terminated"
  ) {
    throw conflictError("war_placement_completed_or_ended");
  }

  if (placementResult.success.status === "inactive") {
    throw conflictError("war_placement_paused");
  }

  return placementResult;
};

export const assignedWarTemplateId = async (
  tx: TransactionClient,
  placement: { programId: bigint; sectionId: bigint | null }
) => {
  const rows = await tx.requirementTemplate.findMany({
    orderBy: [{ versionNo: "desc" }],
    select: {
      id: true,
      requirement: {
        select: { scopeProgramId: true, scopeSectionId: true },
      },
      versionNo: true,
    },
    where: {
      requirement: {
        OR: [
          ...(placement.sectionId === null
            ? []
            : [{ scopeSectionId: placement.sectionId }]),
          {
            scopeProgramId: placement.programId,
            scopeSectionId: null,
          },
          { scopeProgramId: null, scopeSectionId: null },
        ],
        slug: { startsWith: "weekly-accomplishment-report" },
        status: "active",
      },
    },
  });

  const decoded = Result.all(
    rows.map((row) => decodeRowResult(warTemplateRowSchema, row))
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const scopeScore = (row: {
    requirement: {
      scopeProgramId: bigint | null;
      scopeSectionId: bigint | null;
    };
  }) => {
    if (
      row.requirement.scopeSectionId !== null &&
      row.requirement.scopeSectionId === placement.sectionId
    ) {
      return 3;
    }

    if (
      row.requirement.scopeProgramId !== null &&
      row.requirement.scopeProgramId === placement.programId
    ) {
      return 2;
    }

    return 1;
  };

  const [best] = decoded.success.toSorted((left, right) => {
    const score = scopeScore(right) - scopeScore(left);

    if (score !== 0) {
      return score;
    }

    return right.versionNo - left.versionNo;
  });

  return Result.succeed<bigint | null>(best?.id ?? null);
};

export const timeRecordRowOf = (rowInput: {
  breakMinutes: number;
  renderedMinutes: number | null;
  slug: string;
  status: string;
  timeIn: Date;
  timeOut: Date;
  workDate: Date;
}) =>
  Result.map(decodeRowResult(warTimeRecordRowSchema, rowInput), (row) => ({
    breakMinutes: row.breakMinutes,
    renderedMinutes: row.renderedMinutes ?? 0,
    slug: row.slug,
    status: row.status,
    timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
    timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
    workDate: utcToDateOnly(row.workDate),
  }));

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
}) =>
  Result.map(decodeRowResult(warHistoryRowSchema, rowInput), (row) => {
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
  });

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

const jsonDayStatuses = (statuses: WarDayStatusMap | null | undefined) => {
  if (statuses === null || statuses === undefined) {
    return null;
  }

  const value: Record<string, string> = {};

  for (const [date, status] of Object.entries(statuses)) {
    if (status !== undefined && status !== null) {
      value[date] = status;
    }
  }

  return value;
};

const jsonStructuredSnapshot = (
  snapshot: WarStructuredSnapshot | null | undefined
) => {
  if (snapshot === null || snapshot === undefined) {
    return null;
  }

  const accomplishments: Record<string, string> = {};

  for (const [date, text] of Object.entries(snapshot.accomplishments)) {
    accomplishments[date] = text;
  }

  const value: Prisma.InputJsonObject = {
    accomplishments,
    contentHash: snapshot.contentHash,
    dayStatuses: jsonDayStatuses(snapshot.dayStatuses) ?? {},
    days: snapshot.days.map((day) => ({
      breakMinutes: day.breakMinutes,
      date: day.date,
      netMinutes: day.netMinutes,
      records: day.records.map((record) => ({
        breakMinutes: record.breakMinutes,
        renderedMinutes: record.renderedMinutes,
        slug: record.slug,
        status: record.status,
        timeIn: record.timeIn,
        timeOut: record.timeOut,
      })),
      statuses: [...day.statuses],
      timeIn: day.timeIn,
      timeOut: day.timeOut,
      worked: day.worked,
    })),
    placementId: snapshot.placementId,
    studentId: snapshot.studentId,
    weekEnd: snapshot.weekEnd,
    weekStart: snapshot.weekStart,
  };

  return value;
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
  const dayStatuses = jsonDayStatuses(input.dayStatuses);

  const savedRow =
    existingId === null
      ? await tx.weeklyReport.create({
          data: buildCreatedReport({
            actorId,
            createdFileId,
            dayStatuses,
            input,
            now,
            placementId,
            weekEndDate,
            weekStartDate,
          }),
          select: reportSelect,
        })
      : await tx.weeklyReport.update({
          data: buildUpdatedReport({
            createdFileId,
            dayStatuses,
            input,
            now,
            weekEndDate,
          }),
          select: reportSelect,
          where: { id: existingId },
        });

  return decodeRowResult(warReportRecordSchema, savedRow);
};

const buildCreatedReport = (input: {
  actorId: bigint;
  createdFileId: bigint;
  dayStatuses: Prisma.InputJsonObject | Record<string, string> | null;
  input: WarSubmitInput;
  now: Date;
  placementId: bigint;
  weekEndDate: Date;
  weekStartDate: Date;
}) => {
  const data: Prisma.WeeklyReportUncheckedCreateInput = {
    placementId: input.placementId,
    slug: randomUUID(),
    status: "submitted",
    studentId: input.actorId,
    submittedAt: input.now,
    summary: input.input.summary,
    supportingFileId: input.createdFileId,
    weekEndDate: input.weekEndDate,
    weekStartDate: input.weekStartDate,
  };

  if (input.dayStatuses !== null) {
    data.dayStatuses = input.dayStatuses;
  }

  return data;
};

const buildUpdatedReport = (input: {
  createdFileId: bigint;
  dayStatuses: Prisma.InputJsonObject | Record<string, string> | null;
  input: WarSubmitInput;
  now: Date;
  weekEndDate: Date;
}) => {
  const data: Prisma.WeeklyReportUncheckedUpdateInput = {
    reviewFeedback: null,
    reviewedAt: null,
    reviewedById: null,
    status: "submitted",
    submittedAt: input.now,
    summary: input.input.summary,
    supportingFileId: input.createdFileId,
    weekEndDate: input.weekEndDate,
  };

  if (input.dayStatuses !== null) {
    data.dayStatuses = input.dayStatuses;
  }

  return data;
};

export const latestWarVersionFor = async (
  tx: TransactionClient,
  reportId: bigint | null
) => {
  if (reportId === null) {
    return Result.succeed(null);
  }

  const row = await tx.weeklyReportVersion.findFirst({
    orderBy: { revision: "desc" },
    select: {
      contentSha256: true,
      file: { select: { checksumSha256: true } },
      id: true,
      revision: true,
    },
    where: { reportId },
  });

  return row === null
    ? Result.succeed(null)
    : decodeRowResult(warVersionLookupRowSchema, row);
};

const revisionFor = async (
  tx: TransactionClient,
  input: {
    existing: {
      readonly slug: string;
      readonly submittedAt: Date | null;
    } | null;
    latestVersion: { readonly revision: number } | null;
    unchangedContent: boolean;
  }
) => {
  if (input.latestVersion === null) {
    return await submissionRevisionFor(tx, input.existing);
  }

  return input.unchangedContent
    ? input.latestVersion.revision
    : input.latestVersion.revision + 1;
};

export const freshSignatureRequired = (input: {
  inputChecksum: string;
  latestVersion: {
    readonly file: { readonly checksumSha256: string | null };
  } | null;
  unchangedContent: boolean;
}) =>
  input.latestVersion !== null &&
  !input.unchangedContent &&
  input.latestVersion.file.checksumSha256 !== null &&
  input.latestVersion.file.checksumSha256 === input.inputChecksum;

export const saveWarVersion = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    createdFileId: bigint;
    latestVersion: { readonly id: bigint } | null;
    now: Date;
    requirementTemplateId: bigint | null;
    revision: number;
    savedReportId: bigint;
    submit: Pick<
      WarSubmitInput,
      "contentHash" | "dayStatuses" | "structuredSnapshot" | "summary"
    >;
    unchangedContent: boolean;
  }
) => {
  if (input.unchangedContent && input.latestVersion !== null) {
    await tx.weeklyReportVersion.update({
      data: {
        fileId: input.createdFileId,
        submittedAt: input.now,
      },
      where: { id: input.latestVersion.id },
    });

    return;
  }

  const data: Prisma.WeeklyReportVersionUncheckedCreateInput = {
    contentSha256: input.submit.contentHash,
    fileId: input.createdFileId,
    reportId: input.savedReportId,
    requirementTemplateId: input.requirementTemplateId,
    revision: input.revision,
    slug: randomUUID(),
    submittedAt: input.now,
    submittedById: input.actorId,
    summary: input.submit.summary,
  };

  const dayStatuses = jsonDayStatuses(input.submit.dayStatuses);

  if (dayStatuses !== null) {
    data.dayStatuses = dayStatuses;
  }

  const snapshot = jsonStructuredSnapshot(input.submit.structuredSnapshot);

  if (snapshot !== null) {
    data.structuredSnapshot = snapshot;
  }

  await tx.weeklyReportVersion.create({ data });
};

const recordWarSubmitAudits = (
  events: RecordedEvents,
  input: {
    actorId: string;
    checksumSha256: string;
    contentHash: string;
    createdFileSlug: string;
    fileName: string;
    revision: number;
    savedSlug: string;
    sizeBytes: number;
    unchangedContent: boolean;
  }
) => {
  events.audits.push(
    {
      action: "document.upload",
      actorId: input.actorId,
      actorRole: "student",
      metadata: {
        sizeBytes: input.sizeBytes,
        type: "weekly_report",
      },
      outcome: "done",
      targetId: input.createdFileSlug,
      targetType: "file",
    },
    {
      action: "weekly_report.submit",
      actorId: input.actorId,
      actorRole: "student",
      metadata: {
        checksumSha256: input.checksumSha256,
        contentHash: input.contentHash,
        fileName: input.fileName,
        fileDocumentId: input.createdFileSlug,
        revision: input.revision,
        sizeBytes: input.sizeBytes,
        unchangedContent: input.unchangedContent,
      },
      outcome: "done",
      targetId: input.savedSlug,
      targetType: "weekly_report",
    }
  );
};

const saveDraftImpl = async (
  db: Database,
  input: Parameters<WarRepositoryContract["saveDraft"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const actorId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(
    tx,
    input.actorId,
    input.placementId
  );

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const weekStartDate = dateOnlyToUtc(input.weekStart);
  const weekEndDate = dateOnlyToUtc(input.weekEnd);

  const weekTimeRows = await tx.timeRecord.findMany({
    select: { workDate: true },
    where: {
      placementId: placement.id,
      status: { not: "voided" },
      workDate: { gte: weekStartDate, lte: weekEndDate },
    },
  });

  await assertRecordingAllowedOnDates(tx, {
    dates:
      weekTimeRows.length > 0
        ? weekTimeRows.map((row) => utcToDateOnly(row.workDate))
        : [input.weekStart],
    placementId: placement.id,
  });

  const existingRow = await tx.weeklyReport.findUnique({
    select: reportSelect,
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate,
      },
    },
  });

  const existingResult =
    existingRow === null
      ? Result.succeed(null)
      : decodeRowResult(warReportRecordSchema, existingRow);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing !== null && !warStatusEditable(existing.status)) {
    throw conflictError("war_report_locked", {
      status: existing.status,
    });
  }

  const dayStatuses = decodeWarDayStatusesJson(input.dayStatuses);

  const baseCreate = {
    placementId: placement.id,
    slug: randomUUID(),
    status: "draft",
    studentId: actorId,
    summary: input.summary,
    weekEndDate,
    weekStartDate,
  } satisfies Prisma.WeeklyReportUncheckedCreateInput;

  const baseUpdate = {
    summary: input.summary,
    weekEndDate,
  };

  const savedRow =
    existing === null
      ? await tx.weeklyReport.create({
          data:
            dayStatuses === null
              ? baseCreate
              : { ...baseCreate, dayStatuses: { ...dayStatuses } },
          select: reportSelect,
        })
      : await tx.weeklyReport.update({
          data:
            dayStatuses === null
              ? baseUpdate
              : { ...baseUpdate, dayStatuses: { ...dayStatuses } },
          select: reportSelect,
          where: { id: existing.id },
        });

  const savedResult = decodeRowResult(warReportRecordSchema, savedRow);

  if (Result.isFailure(savedResult)) {
    return Result.fail(savedResult.failure);
  }

  const saved = savedResult.success;

  events.audits.push({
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

  return Result.map(reportOf(saved), (report) => ({
    auditEvents: events.audits,
    created: existing === null,
    report,
  }));
};

const submitReportImpl = async (
  db: Database,
  input: Parameters<WarRepositoryContract["submitReport"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const actorId = requireBigInt(input.actorId, "student_record_missing");

  const placementResult = await activePlacementFor(
    tx,
    input.actorId,
    input.placementId
  );

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;
  const weekStartDate = dateOnlyToUtc(input.weekStart);
  const weekEndDate = dateOnlyToUtc(input.weekEnd);

  const weekTimeRows = await tx.timeRecord.findMany({
    select: { workDate: true },
    where: {
      placementId: placement.id,
      status: { not: "voided" },
      workDate: { gte: weekStartDate, lte: weekEndDate },
    },
  });

  const recordedDates =
    weekTimeRows.length > 0
      ? weekTimeRows.map((row) => utcToDateOnly(row.workDate))
      : [input.weekStart];

  await assertRecordingAllowedOnDates(tx, {
    dates: recordedDates,
    placementId: placement.id,
  });

  const existingRow = await tx.weeklyReport.findUnique({
    select: reportSelect,
    where: {
      placementId_weekStartDate: {
        placementId: placement.id,
        weekStartDate,
      },
    },
  });

  const existingResult =
    existingRow === null
      ? Result.succeed(null)
      : decodeRowResult(warReportRecordSchema, existingRow);

  if (Result.isFailure(existingResult)) {
    return Result.fail(existingResult.failure);
  }

  const existing = existingResult.success;

  if (existing !== null && !warStatusEditable(existing.status)) {
    throw conflictError("war_report_locked", {
      status: existing.status,
    });
  }

  const latestVersionResult = await latestWarVersionFor(
    tx,
    existingRow?.id ?? null
  );

  if (Result.isFailure(latestVersionResult)) {
    return Result.fail(latestVersionResult.failure);
  }

  const latestVersion = latestVersionResult.success;

  const unchangedContent =
    latestVersion !== null && latestVersion.contentSha256 === input.contentHash;

  if (
    freshSignatureRequired({
      inputChecksum: input.checksumSha256,
      latestVersion,
      unchangedContent,
    })
  ) {
    throw validationError("hash_mismatch");
  }

  const templateResult = await assignedWarTemplateId(tx, placement);

  if (Result.isFailure(templateResult)) {
    return Result.fail(templateResult.failure);
  }

  const createdFileResult = await createSignedFile(tx, {
    actorId,
    input,
  });

  if (Result.isFailure(createdFileResult)) {
    return Result.fail(createdFileResult.failure);
  }

  const createdFile = createdFileResult.success;
  const previousFileResult = fileRefOf(existing?.supportingFile);

  if (Result.isFailure(previousFileResult)) {
    return Result.fail(previousFileResult.failure);
  }

  const previousFile = previousFileResult.success;

  const revision = await revisionFor(tx, {
    existing,
    latestVersion,
    unchangedContent,
  });

  const existingId = existing?.id ?? null;

  const now = new Date();

  const savedResult = await saveSubmittedReport(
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

  if (Result.isFailure(savedResult)) {
    return Result.fail(savedResult.failure);
  }

  const saved = savedResult.success;

  await saveWarVersion(tx, {
    actorId,
    createdFileId: createdFile.id,
    latestVersion,
    now,
    requirementTemplateId: templateResult.success,
    revision,
    savedReportId: saved.id,
    submit: input,
    unchangedContent,
  });

  recordWarSubmitAudits(events, {
    actorId: input.actorId,
    checksumSha256: input.checksumSha256,
    contentHash: input.contentHash,
    createdFileSlug: createdFile.slug,
    fileName: input.fileName,
    revision,
    savedSlug: saved.slug,
    sizeBytes: input.sizeBytes,
    unchangedContent,
  });

  return Result.map(reportOf(saved), (report) => {
    const outcome: WarSubmitResult = {
      auditEvents: events.audits,
      created: existing === null,
      file: {
        checksumSha256: createdFile.checksumSha256,
        documentId: createdFile.slug,
        fileName: createdFile.originalFilename,
        sizeBytes: Number(createdFile.sizeBytes),
      },
      previousFile,
      report,
      revision,
      unchangedContent,
    };

    return outcome;
  });
};

const createSignedFile = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    input: WarSubmitInput;
  }
) => {
  const row = await tx.file.create({
    data: {
      checksumSha256: input.input.checksumSha256,
      mimeType: input.input.mimeType,
      originalFilename: input.input.fileName,
      scanStatus: "pending",
      sizeBytes: BigInt(input.input.sizeBytes),
      slug: randomUUID(),
      storageKey: input.input.storageKey,
      uploadedById: input.actorId,
      visibility: "private",
    },
    select: fileSelect,
  });

  return decodeRowResult(warFileRecordSchema, row);
};

const buildPrismaWarRepository = (db: Database) => {
  const repository: WarRepositoryContract = {
    listJournalEntries: (input) =>
      dbResultCall("read_journal_notes", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;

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

        return Result.all(
          rows.map((rowInput) =>
            Result.map(
              decodeRowResult(warJournalRowSchema, rowInput),
              (row) => ({
                body: row.accomplishments,
                entryDate: utcToDateOnly(row.journalDate),
                id: row.slug,
                updatedAt: row.updatedAt.toISOString(),
              })
            )
          )
        );
      }),

    listReportHistory: (input) =>
      dbResultCall("read_report_history", async () => {
        const report = await db.weeklyReport.findUnique({
          select: { id: true },
          where: { slug: input.reportSlug },
        });

        if (report !== null) {
          const versions = await db.weeklyReportVersion.findMany({
            orderBy: { revision: "asc" },
            select: {
              contentSha256: true,
              file: { select: { originalFilename: true, slug: true } },
              id: true,
              revision: true,
              submittedAt: true,
              submittedBy: { select: { name: true } },
            },
            where: { reportId: report.id },
          });

          if (versions.length > 0) {
            return Result.succeed(
              versions.map((version) => ({
                action: "weekly_report.submit",
                actorName: version.submittedBy.name,
                actorRole: "student",
                changedDays: [],
                contentSha256: version.contentSha256,
                createdAt: version.submittedAt.toISOString(),
                documentId: version.file.slug,
                fileName: version.file.originalFilename,
                id: String(version.id),
                outcome: "done",
                reason: null,
                recordedMinutes: null,
                revision: version.revision,
              }))
            );
          }
        }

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

        return Result.all(rows.map(historyRowOf));
      }),

    listReports: (input) =>
      dbResultCall("read_weekly_reports", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;

        const rows = await db.weeklyReport.findMany({
          orderBy: { weekStartDate: "asc" },
          select: reportSelect,
          where: { placementId },
        });

        return Result.all(rows.map(reportOf));
      }),

    listTimeRecords: (input) =>
      dbResultCall("read_time_records", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;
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

        return Result.all(rows.map(timeRecordRowOf));
      }),

    readPlacementContext: (input) =>
      dbResultCall("read_placement", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const row = await db.placement.findFirst({
          orderBy: { confirmedAt: "desc" },
          select: placementSelect,
          where: { studentId },
        });

        return row === null ? Result.succeed(null) : placementOf(row);
      }),

    readReport: (input) =>
      dbResultCall("read_weekly_report", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;

        const row = await db.weeklyReport.findUnique({
          select: reportSelect,
          where: {
            placementId_weekStartDate: {
              placementId,
              weekStartDate: dateOnlyToUtc(input.weekStart),
            },
          },
        });

        return row === null ? Result.succeed(null) : reportOf(row);
      }),

    saveDraft: (input) =>
      dbResultCall("save_report_draft", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await saveDraftImpl(db, input, events),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
    submitReport: (input) =>
      dbResultCall("submit_signed_report", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await submitReportImpl(db, input, events),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
  };

  return repository;
};

export const createPrismaWarRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWarRepository);
