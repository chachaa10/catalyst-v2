import { randomUUID } from "node:crypto";

import type {
  Database,
  DatabaseClient as PrismaDatabaseClient,
  ResultType,
  Collection,
  CollectionRowOf,
  DefaultCollectionTypeState,
  HasRow,
  HasTypeState,
  PostgresClient,
} from "@catalyst-v2/db";
import { and, or } from "@catalyst-v2/db";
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
import type { Schema } from "effect";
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

type TransactionClient = PrismaDatabaseClient;

type DbContract<T> = T extends PostgresClient<infer C, infer _> ? C : never;

type Contract = DbContract<Database>;

type IncludeRefinement<Model extends string> = Pick<
  Collection<Contract, Model>,
  "select" | "include" | "orderBy" | "limit" | "where"
> &
  HasRow<CollectionRowOf<Collection<Contract, Model>>> &
  HasTypeState<DefaultCollectionTypeState> & { readonly modelName: Model };

type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonObject
  | readonly JsonValue[];

interface JsonObject {
  readonly [key: string]: JsonValue;
}

interface WarDayStatusesEncoded {
  readonly [date: string]:
    | "absent"
    | "day_off"
    | "holiday"
    | "no_duty"
    | "worked";
}

const writableJsonOf = (value: unknown | JsonValue): unknown => {
  if (Array.isArray(value)) {
    return value.map(writableJsonOf);
  }

  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value)) {
      result[key] = writableJsonOf(item);
    }

    return result;
  }

  return value;
};

const dateOf = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

const dateTextOf = (value: Date | string) =>
  typeof value === "string" ? value : utcToDateOnly(value);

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

const fileFields = [
  "checksumSha256",
  "id",
  "originalFilename",
  "sizeBytes",
  "slug",
] as const;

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

const reportQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.WeeklyReport.select(
    "createdAt",
    "dayStatuses",
    "id",
    "reviewFeedback",
    "reviewedAt",
    "slug",
    "status",
    "submittedAt",
    "summary",
    "updatedAt",
    "weekEndDate",
    "weekStartDate"
  )
    .include("reviewedBy")
    .include("supportingFile");

type ReportRecord = ResultType<ReturnType<typeof reportQuery>>;

const reportRecordOf = (row: ReportRecord) => ({
  createdAt: row.createdAt,
  dayStatuses: (row.dayStatuses ?? null) as WarDayStatusesEncoded | null,
  id: row.id,
  reviewFeedback: row.reviewFeedback,
  reviewedAt: row.reviewedAt,
  reviewedBy: row.reviewedBy === null ? null : { name: row.reviewedBy.name },
  slug: row.slug,
  status: row.status,
  submittedAt: row.submittedAt,
  summary: row.summary,
  supportingFile:
    row.supportingFile === null
      ? null
      : {
          checksumSha256: row.supportingFile.checksumSha256,
          id: row.supportingFile.id,
          originalFilename: row.supportingFile.originalFilename,
          sizeBytes: row.supportingFile.sizeBytes,
          slug: row.supportingFile.slug,
        },
  updatedAt: row.updatedAt,
  weekEndDate: dateOf(row.weekEndDate),
  weekStartDate: dateOf(row.weekStartDate),
});

const reportViewOf = (row: Schema.Schema.Type<typeof warReportRecordSchema>) =>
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
  }));

const placementQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.Placement.select(
    "completedAt",
    "confirmedAt",
    "endedAt",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "positionTitle",
    "schedule",
    "slug",
    "status",
    "studentId",
    "supervisorName"
  )
    .include("adviser")
    .include("company")
    .include("program", (program: IncludeRefinement<"Program">) =>
      program.include("institution")
    )
    .include("section")
    .include("student", (student: IncludeRefinement<"User">) =>
      student.include("studentProfile")
    );

interface PlacementRecord {
  adviser: { name: string | null } | null;
  company: { registeredName: string };
  completedAt: Date | null;
  confirmedAt: Date;
  endedAt: Date | null;
  id: bigint;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  program: {
    abbreviation: string;
    institution: { name: string };
    name: string;
  } | null;
  schedule: string | null;
  section: { generatedName: string } | null;
  status: string;
  student: {
    name: string;
    studentProfile: { studentId: string } | null;
  } | null;
  studentId: bigint;
  supervisorName: string | null;
  slug: string;
}

const placementRecordOf = (row: PlacementRecord) => {
  if (row.program === null || row.student === null) {
    throw notFoundError("placement");
  }

  return {
    ...row,
    officialCompletionDate:
      row.officialCompletionDate === null
        ? null
        : dateOf(row.officialCompletionDate),
    officialStartDate:
      row.officialStartDate === null ? null : dateOf(row.officialStartDate),
    program: row.program,
    student: row.student,
  };
};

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
  Result.map(
    decodeRowResult(warPlacementRecordSchema, placementRecordOf(rowInput)),
    (row) => ({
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
    })
  );

const placementIdFor = async (
  client: TransactionClient | Database,
  placementSlug: string
) => {
  const row = await client.orm.public.Placement.select("id")
    .where({ slug: placementSlug })
    .first();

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

  const row = await tx.orm.public.Placement.select(
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "programId",
    "sectionId",
    "slug",
    "status",
    "studentId"
  )
    .where({ slug: placementSlug, studentId })
    .first();

  if (row === null) {
    throw notFoundError("placement");
  }

  const decoded = decodeRowResult(ownedPlacementRowSchema, {
    ...row,
    officialCompletionDate:
      row.officialCompletionDate === null
        ? null
        : dateOf(row.officialCompletionDate),
    officialStartDate:
      row.officialStartDate === null ? null : dateOf(row.officialStartDate),
  });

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
  const { programId, sectionId } = placement;

  const rows = await tx.orm.public.RequirementTemplate.select("id", "versionNo")
    .orderBy((row) => row.versionNo.desc())
    .include("requirement")
    .where((row) =>
      row.requirement.some((requirement) =>
        and(
          requirement.slug.like("weekly-accomplishment-report%"),
          requirement.status.eq("active"),
          or(
            ...(sectionId === null
              ? []
              : [requirement.scopeSectionId.eq(sectionId)]),
            and(
              requirement.scopeProgramId.eq(programId),
              requirement.scopeSectionId.isNull()
            ),
            and(
              requirement.scopeProgramId.isNull(),
              requirement.scopeSectionId.isNull()
            )
          )
        )
      )
    )
    .all();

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
      row.requirement.scopeSectionId === sectionId
    ) {
      return 3;
    }

    if (
      row.requirement.scopeProgramId !== null &&
      row.requirement.scopeProgramId === programId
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
  workDate: Date | string;
}) =>
  Result.map(
    decodeRowResult(warTimeRecordRowSchema, {
      ...rowInput,
      workDate: dateOf(rowInput.workDate),
    }),
    (row) => ({
      breakMinutes: row.breakMinutes,
      renderedMinutes: row.renderedMinutes ?? 0,
      slug: row.slug,
      status: row.status,
      timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
      timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
      workDate: utcToDateOnly(row.workDate),
    })
  );

const metaObject = (value: unknown): Record<string, unknown> => {
  const writable = writableJsonOf(value);

  if (!Predicate.isObject(writable) || Array.isArray(writable)) {
    return {};
  }

  return writable;
};

const metaText = (meta: Record<string, unknown>, key: string) => {
  const value = meta[key];

  return Predicate.isString(value) ? value : null;
};

const metaNumber = (meta: Record<string, unknown>, key: string) => {
  const value = meta[key];

  return Predicate.isNumber(value) && Number.isFinite(value) ? value : null;
};

const metaDays = (meta: Record<string, unknown>, key: string) => {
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
  newValues: JsonValue;
  reason: string | null;
}) =>
  Result.map(
    decodeRowResult(warHistoryRowSchema, {
      ...rowInput,
      actor: rowInput.actor === null ? null : { name: rowInput.actor.name },
      newValues: writableJsonOf(rowInput.newValues ?? {}),
    }),
    (row) => {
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
    }
  );

const submissionRevisionFor = async (
  tx: TransactionClient,
  existing: { slug: string; submittedAt: Date | null } | null
) => {
  const priorSubmits =
    existing === null
      ? 0
      : (
          await tx.orm.public.AuditLog.where({
            action: "weekly_report.submit",
            entitySlug: existing.slug,
            entityType: "weekly_report",
          }).aggregate((aggregate) => ({ total: aggregate.count() }))
        ).total;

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

  const value: JsonObject = {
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
  weekStartDate: string,
  weekEndDate: string
) => {
  const dayStatuses = jsonDayStatuses(input.dayStatuses);

  const savedRow =
    existingId === null
      ? await reportQuery(tx).create(
          buildCreatedReport({
            actorId,
            createdFileId,
            dayStatuses,
            input,
            now,
            placementId,
            weekEndDate,
            weekStartDate,
          })
        )
      : await reportQuery(tx).where({ id: existingId }).updateFirst(
          buildUpdatedReport({
            createdFileId,
            dayStatuses,
            input,
            now,
            weekEndDate,
          })
        );

  if (savedRow === null) {
    throw notFoundError("report");
  }

  return decodeRowResult(warReportRecordSchema, reportRecordOf(savedRow));
};

const buildCreatedReport = (input: {
  actorId: bigint;
  createdFileId: bigint;
  dayStatuses: JsonValue;
  input: WarSubmitInput;
  now: Date;
  placementId: bigint;
  weekEndDate: string;
  weekStartDate: string;
}) => ({
  dayStatuses: input.dayStatuses,
  placementId: input.placementId,
  slug: randomUUID(),
  status: "submitted" as const,
  studentId: input.actorId,
  submittedAt: input.now,
  summary: input.input.summary,
  supportingFileId: input.createdFileId,
  weekEndDate: input.weekEndDate,
  weekStartDate: input.weekStartDate,
});

const buildUpdatedReport = (input: {
  createdFileId: bigint;
  dayStatuses: JsonValue;
  input: WarSubmitInput;
  now: Date;
  weekEndDate: string;
}) => ({
  dayStatuses: input.dayStatuses,
  reviewFeedback: null,
  reviewedAt: null,
  reviewedById: null,
  status: "submitted" as const,
  submittedAt: input.now,
  summary: input.input.summary,
  supportingFileId: input.createdFileId,
  weekEndDate: input.weekEndDate,
});

export const latestWarVersionFor = async (
  tx: TransactionClient,
  reportId: bigint | null
) => {
  if (reportId === null) {
    return Result.succeed(null);
  }

  const row = await tx.orm.public.WeeklyReportVersion.select(
    "contentSha256",
    "id",
    "revision"
  )
    .orderBy((version) => version.revision.desc())
    .include("file")
    .where({ reportId })
    .first();

  return row === null
    ? Result.succeed(null)
    : decodeRowResult(warVersionLookupRowSchema, {
        contentSha256: row.contentSha256,
        file: { checksumSha256: row.file.checksumSha256 },
        id: row.id,
        revision: row.revision,
      });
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
    await tx.orm.public.WeeklyReportVersion.where({
      id: input.latestVersion.id,
    }).updateFirst({
      fileId: input.createdFileId,
      submittedAt: input.now,
    });

    return;
  }

  await tx.orm.public.WeeklyReportVersion.create({
    contentSha256: input.submit.contentHash,
    dayStatuses: jsonDayStatuses(input.submit.dayStatuses),
    fileId: input.createdFileId,
    reportId: input.savedReportId,
    requirementTemplateId: input.requirementTemplateId,
    revision: input.revision,
    slug: randomUUID(),
    structuredSnapshot: jsonStructuredSnapshot(input.submit.structuredSnapshot),
    submittedAt: input.now,
    submittedById: input.actorId,
    summary: input.submit.summary,
  });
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

  const weekTimeRows = await tx.orm.public.TimeRecord.select("workDate")
    .where({ placementId: placement.id })
    .where((row) => row.status.neq("voided"))
    .where((row) => row.workDate.gte(input.weekStart))
    .where((row) => row.workDate.lte(input.weekEnd))
    .all();

  await assertRecordingAllowedOnDates(tx, {
    dates:
      weekTimeRows.length > 0
        ? weekTimeRows.map((row) => dateTextOf(row.workDate))
        : [input.weekStart],
    placementId: placement.id,
  });

  const existingRow = await reportQuery(tx)
    .where({ placementId: placement.id, weekStartDate: input.weekStart })
    .first();

  const existingResult =
    existingRow === null
      ? Result.succeed(null)
      : decodeRowResult(warReportRecordSchema, reportRecordOf(existingRow));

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
    status: "draft" as const,
    studentId: actorId,
    summary: input.summary,
    weekEndDate: input.weekEnd,
    weekStartDate: input.weekStart,
  };

  const baseUpdate = {
    summary: input.summary,
    weekEndDate: input.weekEnd,
  };

  const savedRow =
    existing === null
      ? await reportQuery(tx).create(
          dayStatuses === null
            ? baseCreate
            : { ...baseCreate, dayStatuses: { ...dayStatuses } }
        )
      : await reportQuery(tx)
          .where({ id: existing.id })
          .updateFirst(
            dayStatuses === null
              ? baseUpdate
              : { ...baseUpdate, dayStatuses: { ...dayStatuses } }
          );

  if (savedRow === null) {
    throw notFoundError("report");
  }

  const savedResult = Result.flatMap(
    decodeRowResult(warReportRecordSchema, reportRecordOf(savedRow)),
    reportViewOf
  );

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

  return Result.succeed({
    auditEvents: events.audits,
    created: existing === null,
    report: saved,
  });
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

  const weekTimeRows = await tx.orm.public.TimeRecord.select("workDate")
    .where({ placementId: placement.id })
    .where((row) => row.status.neq("voided"))
    .where((row) => row.workDate.gte(input.weekStart))
    .where((row) => row.workDate.lte(input.weekEnd))
    .all();

  const recordedDates =
    weekTimeRows.length > 0
      ? weekTimeRows.map((row) => dateTextOf(row.workDate))
      : [input.weekStart];

  await assertRecordingAllowedOnDates(tx, {
    dates: recordedDates,
    placementId: placement.id,
  });

  const existingRow = await reportQuery(tx)
    .where({ placementId: placement.id, weekStartDate: input.weekStart })
    .first();

  const existingResult =
    existingRow === null
      ? Result.succeed(null)
      : decodeRowResult(warReportRecordSchema, reportRecordOf(existingRow));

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
    input.weekStart,
    input.weekEnd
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

  return Result.map(
    reportViewOf(saved),
    (report) =>
      ({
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
      }) satisfies WarSubmitResult
  );
};

const createSignedFile = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    input: WarSubmitInput;
  }
) => {
  const row = await tx.orm.public.File.select(...fileFields).create({
    checksumSha256: input.input.checksumSha256,
    mimeType: input.input.mimeType,
    originalFilename: input.input.fileName,
    scanStatus: "pending",
    sizeBytes: BigInt(input.input.sizeBytes),
    slug: randomUUID(),
    storageKey: input.input.storageKey,
    uploadedById: input.actorId,
    visibility: "private",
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

        const rows = await db.orm.public.DailyJournal.select(
          "accomplishments",
          "journalDate",
          "slug",
          "updatedAt"
        )
          .orderBy((row) => row.journalDate.asc())
          .where({ deletedAt: null, placementId })
          .where((row) => row.journalDate.gte(input.weekStart))
          .where((row) => row.journalDate.lte(input.weekEnd))
          .all();

        return Result.all(
          rows.map((rowInput) =>
            Result.map(
              decodeRowResult(warJournalRowSchema, {
                ...rowInput,
                journalDate: dateOf(rowInput.journalDate),
              }),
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
        const report = await db.orm.public.WeeklyReport.select("id")
          .where({ slug: input.reportSlug })
          .first();

        if (report !== null) {
          const versions = await db.orm.public.WeeklyReportVersion.select(
            "contentSha256",
            "id",
            "revision",
            "submittedAt"
          )
            .orderBy((version) => version.revision.asc())
            .include("file")
            .include("submittedBy")
            .where({ reportId: report.id })
            .all();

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

        const rows = await db.orm.public.AuditLog.select(
          "action",
          "actorRole",
          "createdAt",
          "entitySlug",
          "id",
          "newValues",
          "reason"
        )
          .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
          .include("actor")
          .where((row) => row.action.like("weekly_report.%"))
          .where({
            entitySlug: input.reportSlug,
            entityType: "weekly_report",
          })
          .all();

        return Result.all(rows.map(historyRowOf));
      }),

    listReports: (input) =>
      dbResultCall("read_weekly_reports", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;

        const rows = await reportQuery(db)
          .orderBy((row) => row.weekStartDate.asc())
          .where({ placementId })
          .all();

        return Result.all(
          rows.map((row) =>
            Result.flatMap(
              decodeRowResult(warReportRecordSchema, reportRecordOf(row)),
              reportViewOf
            )
          )
        );
      }),

    listTimeRecords: (input) =>
      dbResultCall("read_time_records", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;
        const { weekStart } = input;
        const { weekEnd } = input;

        const rows = await db.orm.public.TimeRecord.select(
          "breakMinutes",
          "renderedMinutes",
          "slug",
          "status",
          "timeIn",
          "timeOut",
          "workDate"
        )
          .orderBy([(row) => row.workDate.asc(), (row) => row.timeIn.asc()])
          .where({ placementId })
          .where((row) => row.status.neq("voided"))
          .with(
            (query) =>
              weekStart !== undefined &&
              weekStart !== null &&
              weekStart.length > 0 &&
              query.where((row) => row.workDate.gte(weekStart))
          )
          .with(
            (query) =>
              weekEnd !== undefined &&
              weekEnd !== null &&
              weekEnd.length > 0 &&
              query.where((row) => row.workDate.lte(weekEnd))
          )
          .all();

        return Result.all(rows.map(timeRecordRowOf));
      }),

    readPlacementContext: (input) =>
      dbResultCall("read_placement", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const row = await placementQuery(db)
          .orderBy((placement) => placement.confirmedAt.desc())
          .where({ studentId })
          .first();

        return row === null ? Result.succeed(null) : placementOf(row);
      }),

    readReport: (input) =>
      dbResultCall("read_weekly_report", async () => {
        const placementIdResult = await placementIdFor(db, input.placementId);

        if (Result.isFailure(placementIdResult)) {
          return Result.fail(placementIdResult.failure);
        }

        const placementId = placementIdResult.success;

        const row = await reportQuery(db)
          .where({ placementId, weekStartDate: input.weekStart })
          .first();

        return row === null
          ? Result.succeed(null)
          : Result.flatMap(
              decodeRowResult(warReportRecordSchema, reportRecordOf(row)),
              reportViewOf
            );
      }),

    saveDraft: (input) =>
      dbResultCall("save_report_draft", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await saveDraftImpl(db, input, events),
          (outcome) => ({
            ...outcome,
            auditEvents: events.audits,
          })
        );
      }),
    submitReport: (input) =>
      dbResultCall("submit_signed_report", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await submitReportImpl(db, input, events),
          (outcome) => ({
            ...outcome,
            auditEvents: events.audits,
          })
        );
      }),
  };

  return repository;
};

export const createPrismaWarRepository = () =>
  repositoryOnActiveDatabase(buildPrismaWarRepository);
