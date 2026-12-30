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
import { studentNoticeTemplates } from "@core/modules/notifications/notifications.public";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type { RecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import { createRecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import type {
  SavedTimeRecordView,
  TimeContextRead,
  TimePlacementView,
  TimeRecordRepositoryContract,
  TimeRecordRowView,
  TimeReviewCorrectionInput,
  TimeSaveInput,
  TimeSaveResult,
} from "@core/modules/ojt-records/application/ports/time-record-repository";
import {
  dateOnlyToUtc,
  isValidDateOnly,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import {
  formatClockTime,
  isEditableTimeRecordStatus,
  minutesOfUtcDate,
  parseClockToMinutes,
  defaultDailyLimitMinutes,
  timeRecordStatuses,
} from "@core/modules/ojt-records/domain/time-record";
import type {
  DayComputation,
  TimeRecordStatus,
} from "@core/modules/ojt-records/domain/time-record";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import {
  latestTimeRecordRowSchema,
  ownedTimeRecordRowSchema,
  savedTimeRecordRowSchema,
  slugRowSchema,
  timeActionRowSchema,
  timeOwnedActionRowSchema,
  timePlacementRecordSchema,
  timeRecordRowSchema,
  timeVoidedRowSchema,
  workDateRowSchema,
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

const dateOf = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

const dateTextOf = (value: Date | string) =>
  typeof value === "string" ? value : utcToDateOnly(value);

const withWorkDate = <T extends { workDate: Date | string }>(row: T) => ({
  ...row,
  workDate: dateOf(row.workDate),
});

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

const runOnClient = async <A>(
  client: PrismaDatabaseClient,
  run: (tx: PrismaDatabaseClient) => Promise<A>
) => await run(client);

const requireBigInt = (value: string, reason: OjtRecordsValidationReason) => {
  const parsed = toBigIntId(value);

  if (parsed === null) {
    throw validationError(reason);
  }

  return parsed;
};

const hasActiveAdviserAssignment = async (
  tx: TransactionClient,
  input: {
    adviserId: bigint;
    programId: bigint;
    sectionId: bigint | null;
    termId: bigint | null;
  }
) => {
  if (input.termId === null) {
    return false;
  }

  const { sectionId, termId } = input;

  const row = await tx.orm.public.AdviserAssignment.select("id")
    .where({
      adviserId: input.adviserId,
      programId: input.programId,
      revokedAt: null,
      status: "active",
      termId,
    })
    .where((assignment) =>
      assignment.adviser.some((adviser) =>
        and(
          adviser.archivedAt.eq(null),
          adviser.role.eq("adviser"),
          adviser.status.eq("active")
        )
      )
    )
    .where((assignment) =>
      assignment.term.some((term) => term.archivedAt.eq(null))
    )
    .with((query) =>
      sectionId === null
        ? query.where((assignment) => assignment.sectionId.eq(null))
        : query.where((assignment) =>
            or(
              assignment.sectionId.eq(sectionId),
              assignment.sectionId.eq(null)
            )
          )
    )
    .first();

  return row !== null;
};

const timeRecordLocked = (status: string) =>
  conflictError("time_record_locked", { status });

const placementQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.Placement.select(
    "adviserId",
    "companyId",
    "dailyLimitMinutesSnapshot",
    "id",
    "officialCompletionDate",
    "officialStartDate",
    "positionTitle",
    "schedule",
    "slug",
    "status",
    "studentId"
  )
    .include("adviser")
    .include("company");

interface PlacementRecord {
  adviser: { name: string | null } | null;
  adviserId: bigint | null;
  company: { registeredName: string };
  companyId: bigint;
  id: bigint;
  officialCompletionDate: string | null;
  officialStartDate: string | null;
  positionTitle: string;
  schedule: string | null;
  slug: string;
  status: string;
  studentId: bigint;
}

const placementRecordOf = (row: PlacementRecord) => ({
  ...row,
  officialCompletionDate:
    row.officialCompletionDate === null
      ? null
      : dateOf(row.officialCompletionDate),
  officialStartDate:
    row.officialStartDate === null ? null : dateOf(row.officialStartDate),
});

const placementViewOf = (rowInput: PlacementRecord) =>
  Result.map(
    decodeRowResult(timePlacementRecordSchema, placementRecordOf(rowInput)),
    (row) =>
      ({
        adviserName: row.adviser?.name ?? null,
        companyName: row.company.registeredName,
        id: String(row.id),
        officialCompletionDate:
          row.officialCompletionDate === null
            ? null
            : utcToDateOnly(row.officialCompletionDate),
        officialStartDate:
          row.officialStartDate === null
            ? null
            : utcToDateOnly(row.officialStartDate),
        positionTitle: row.positionTitle,
        schedule: row.schedule,
        slug: row.slug,
        status: row.status,
      }) satisfies TimePlacementView
  );

const dateTimeFor = (date: string, minute: number) =>
  new Date(dateOnlyToUtc(date).getTime() + minute * 60_000);

const recordRowOf = (rowInput: {
  breakMinutes: number;
  renderedMinutes: number | null;
  reviewReason: string | null;
  reviewedAt: Date | null;
  slug: string;
  status: string;
  submittedAt: Date | null;
  timeIn: Date;
  timeOut: Date;
  updatedAt: Date;
  workDate: Date | string;
}) =>
  Result.map(
    decodeRowResult(timeRecordRowSchema, withWorkDate(rowInput)),
    (row) =>
      ({
        breakMinutes: row.breakMinutes,
        excessMinutes: 0,
        renderedMinutes: row.renderedMinutes ?? 0,
        reviewReason: row.reviewReason,
        reviewedAt:
          row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
        slug: row.slug,
        status: row.status,
        submittedAt:
          row.submittedAt === null ? null : row.submittedAt.toISOString(),
        timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
        timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
        updatedAt: row.updatedAt.toISOString(),
        workDate: utcToDateOnly(row.workDate),
      }) satisfies TimeRecordRowView
  );

const savedViewOf = (
  rowInput: {
    breakMinutes: number;
    renderedMinutes: number | null;
    slug: string;
    status: string;
    timeIn: Date;
    timeOut: Date;
    workDate: Date | string;
  },
  day: DayComputation
) =>
  Result.map(
    decodeRowResult(savedTimeRecordRowSchema, withWorkDate(rowInput)),
    (row) =>
      ({
        breakMinutes: row.breakMinutes,
        excessMinutes: day.excessMinutes,
        offSchedule: day.offSchedule,
        renderedMinutes: row.renderedMinutes ?? day.renderedMinutes,
        slug: row.slug,
        status: row.status,
        timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
        timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
        workDate: utcToDateOnly(row.workDate),
      }) satisfies SavedTimeRecordView
  );

const appendDayExplanations = (
  events: RecordedEvents,
  input: {
    actorId: string;
    dailyLimitMinutes: number;
    day: DayComputation;
    excessExplanation: string;
    offScheduleExplanation: string;
    slug: string;
  }
) => {
  if (input.day.excessMinutes > 0 && input.excessExplanation.length > 0) {
    events.audits.push({
      action: "time_record.excess_explanation",
      actorId: input.actorId,
      actorRole: "student",
      metadata: {
        dailyLimitMinutes: input.dailyLimitMinutes,
        excessMinutes: input.day.excessMinutes,
        explanation: input.excessExplanation,
        renderedMinutes: input.day.renderedMinutes,
        workDate: input.day.date,
      },
      outcome: "done",
      targetId: input.slug,
      targetType: "time_record",
    });
  }

  if (input.day.offSchedule && input.offScheduleExplanation.length > 0) {
    events.audits.push({
      action: "time_record.off_schedule_explanation",
      actorId: input.actorId,
      actorRole: "student",
      metadata: {
        explanation: input.offScheduleExplanation,
        workDate: input.day.date,
      },
      outcome: "done",
      targetId: input.slug,
      targetType: "time_record",
    });
  }
};

const validateNewDay = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  day: DayComputation
) => {
  const workDate = dateOnlyToUtc(day.date);

  const existingRow = await tx.orm.public.TimeRecord.select("workDate")
    .where({ placementId, studentId, workDate: dateTextOf(workDate) })
    .where((record) => record.status.neq("voided"))
    .first();

  if (existingRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(workDateRowSchema, withWorkDate(existingRow));

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  if (decoded.success.workDate.getTime() === workDate.getTime()) {
    throw conflictError("time_date_taken");
  }

  return Result.succeed(null);
};

const validateNewDays = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  days: readonly DayComputation[],
  index: number
) => {
  const day = days[index];

  if (day === undefined) {
    return Result.succeed(null);
  }

  const validated = await validateNewDay(tx, studentId, placementId, day);

  if (Result.isFailure(validated)) {
    return Result.fail(validated.failure);
  }

  return await validateNewDays(tx, studentId, placementId, days, index + 1);
};

const createDayRecord = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  input: TimeSaveInput,
  day: DayComputation,
  events: RecordedEvents
) => {
  const rowInput = await tx.orm.public.TimeRecord.select(
    "breakMinutes",
    "renderedMinutes",
    "slug",
    "status",
    "timeIn",
    "timeOut",
    "workDate"
  ).create({
    breakMinutes: day.breakMinutes,
    placementId,
    renderedMinutes: day.renderedMinutes,
    slug: randomUUID(),
    status: "draft",
    studentId,
    timeIn: dateTimeFor(day.date, day.timeInMinutes),
    timeOut: dateTimeFor(day.date, day.timeOutMinutes),
    workDate: day.date,
  });

  const decoded = decodeRowResult(
    savedTimeRecordRowSchema,
    withWorkDate(rowInput)
  );

  if (Result.isFailure(decoded)) {
    return Result.fail(decoded.failure);
  }

  const row = decoded.success;

  events.audits.push({
    action: "time_record.create",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      breakMinutes: row.breakMinutes,
      renderedMinutes: row.renderedMinutes,
      workDate: day.date,
    },
    outcome: "done",
    targetId: row.slug,
    targetType: "time_record",
  });
  appendDayExplanations(events, {
    actorId: input.actorId,
    dailyLimitMinutes: input.dailyLimitMinutes,
    day,
    excessExplanation: input.excessExplanation,
    offScheduleExplanation: input.offScheduleExplanation,
    slug: row.slug,
  });

  return savedViewOf(row, day);
};

const createSavedDays = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  input: TimeSaveInput,
  saved: SavedTimeRecordView[],
  index: number,
  events: RecordedEvents
) => {
  const day = input.days[index];

  if (day === undefined) {
    return Result.succeed(saved);
  }

  const recordResult = await createDayRecord(
    tx,
    studentId,
    placementId,
    input,
    day,
    events
  );

  if (Result.isFailure(recordResult)) {
    return Result.fail(recordResult.failure);
  }

  saved.push(recordResult.success);

  return await createSavedDays(
    tx,
    studentId,
    placementId,
    input,
    saved,
    index + 1,
    events
  );
};

const writeCreatedDays = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  input: TimeSaveInput,
  events: RecordedEvents
) => {
  const validated = await validateNewDays(
    tx,
    studentId,
    placementId,
    input.days,
    0
  );

  if (Result.isFailure(validated)) {
    return Result.fail(validated.failure);
  }

  const saved: SavedTimeRecordView[] = [];

  return await createSavedDays(
    tx,
    studentId,
    placementId,
    input,
    saved,
    0,
    events
  );
};

const updateExistingTimeRecordOnClient = async (
  tx: TransactionClient,
  input: TimeSaveInput,
  entryId: string,
  placementId: bigint,
  studentId: bigint,
  events: RecordedEvents
) => {
  const ownedRow = await tx.orm.public.TimeRecord.select(
    "breakMinutes",
    "id",
    "renderedMinutes",
    "slug",
    "status",
    "timeIn",
    "timeOut",
    "workDate"
  )
    .where({ placementId, slug: entryId, studentId })
    .where((record) => record.status.neq("voided"))
    .first();

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(
    ownedTimeRecordRowSchema,
    withWorkDate(ownedRow)
  );

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = ownedDecoded.success;

  if (!isEditableTimeRecordStatus(owned.status)) {
    throw timeRecordLocked(owned.status);
  }

  await assertRecordingAllowedOnDates(tx, {
    dates: input.days.map((day) => day.date),
    placementId,
  });

  const [day] = input.days;

  if (day === undefined) {
    throw validationError("time_intervals_required");
  }

  if (input.days.length > 1) {
    throw validationError("time_overnight_edit");
  }

  const duplicate = await tx.orm.public.TimeRecord.select("slug")
    .where({ placementId, studentId, workDate: day.date })
    .where((record) => record.id.neq(owned.id))
    .where((record) => record.status.neq("voided"))
    .first();

  if (duplicate !== null) {
    const duplicateDecoded = decodeRowResult(slugRowSchema, duplicate);

    if (Result.isFailure(duplicateDecoded)) {
      return Result.fail(duplicateDecoded.failure);
    }

    throw conflictError("time_date_taken");
  }

  const updatedRow = await tx.orm.public.TimeRecord.where({ id: owned.id })
    .select(
      "breakMinutes",
      "renderedMinutes",
      "slug",
      "status",
      "timeIn",
      "timeOut",
      "workDate"
    )
    .updateFirst({
      breakMinutes: day.breakMinutes,
      renderedMinutes: day.renderedMinutes,
      timeIn: dateTimeFor(day.date, day.timeInMinutes),
      timeOut: dateTimeFor(day.date, day.timeOutMinutes),
      workDate: day.date,
    });

  if (updatedRow === null) {
    throw notFoundError("time_record");
  }

  const updatedDecoded = decodeRowResult(
    savedTimeRecordRowSchema,
    withWorkDate(updatedRow)
  );

  if (Result.isFailure(updatedDecoded)) {
    return Result.fail(updatedDecoded.failure);
  }

  const updated = updatedDecoded.success;

  events.audits.push({
    action: "time_record.update",
    actorId: input.actorId,
    actorRole: "student",
    metadata: {
      breakMinutes: updated.breakMinutes,
      renderedMinutes: updated.renderedMinutes,
      workDate: day.date,
    },
    outcome: "done",
    targetId: updated.slug,
    targetType: "time_record",
  });
  appendDayExplanations(events, {
    actorId: input.actorId,
    dailyLimitMinutes: input.dailyLimitMinutes,
    day,
    excessExplanation: input.excessExplanation,
    offScheduleExplanation: input.offScheduleExplanation,
    slug: updated.slug,
  });

  return Result.map(savedViewOf(updated, day), (record) => {
    const outcome: Omit<TimeSaveResult, "auditEvents"> = {
      created: false,
      previous: {
        breakMinutes: owned.breakMinutes,
        renderedMinutes: owned.renderedMinutes ?? 0,
        status: owned.status,
        timeIn: formatClockTime(minutesOfUtcDate(owned.timeIn)),
        timeOut: formatClockTime(minutesOfUtcDate(owned.timeOut)),
      },
      records: [record],
    };

    return outcome;
  });
};

const saveRecordOnClient = async (
  tx: TransactionClient,
  input: TimeSaveInput,
  events: RecordedEvents
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementId = requireBigInt(
    input.placementId,
    "placement_record_missing"
  );

  const placementRow = await placementQuery(tx)
    .where({ id: placementId, studentId })
    .where((placement) =>
      placement.status.in([
        "pending_requirements",
        "pending_deployment",
        "active",
      ])
    )
    .first();

  if (placementRow === null) {
    throw conflictError("time_placement_inactive");
  }

  await assertRecordingAllowedOnDates(tx, {
    dates: input.days.map((day) => day.date),
    placementId,
  });

  const placementDecoded = decodeRowResult(
    timePlacementRecordSchema,
    placementRecordOf(placementRow)
  );

  if (Result.isFailure(placementDecoded)) {
    return Result.fail(placementDecoded.failure);
  }

  const placement = placementDecoded.success;

  if (input.days.length === 0) {
    throw validationError("time_intervals_required");
  }

  if (input.entryId === null) {
    return Result.map(
      await writeCreatedDays(tx, studentId, placement.id, input, events),
      (records) => {
        const outcome: Omit<TimeSaveResult, "auditEvents"> = {
          created: true,
          previous: null,
          records,
        };

        return outcome;
      }
    );
  }

  return await updateExistingTimeRecordOnClient(
    tx,
    input,
    input.entryId,
    placement.id,
    studentId,
    events
  );
};

const editableSubmitOwnerOrThrow = (owned: {
  id: bigint;
  status: string;
  workDate: Date;
}) => {
  if (isEditableTimeRecordStatus(owned.status)) {
    return owned;
  }

  if (owned.status === "submitted") {
    throw conflictError("time_record_already_submitted");
  }

  throw timeRecordLocked(owned.status);
};

const voidRecordImpl = async (
  db: Database,
  input: Parameters<TimeRecordRepositoryContract["voidRecord"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const ownedRow = await tx.orm.public.TimeRecord.select(
    "id",
    "slug",
    "status",
    "workDate"
  )
    .where({ slug: input.slug, studentId })
    .where((record) => record.status.neq("voided"))
    .first();

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(
    timeOwnedActionRowSchema,
    withWorkDate(ownedRow)
  );

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = ownedDecoded.success;

  if (!isEditableTimeRecordStatus(owned.status)) {
    throw timeRecordLocked(owned.status);
  }

  const updatedRow = await tx.orm.public.TimeRecord.where({ id: owned.id })
    .select("slug", "status", "workDate")
    .updateFirst({ status: "voided" });

  if (updatedRow === null) {
    throw notFoundError("time_record");
  }

  const updatedDecoded = decodeRowResult(
    timeVoidedRowSchema,
    withWorkDate(updatedRow)
  );

  if (Result.isFailure(updatedDecoded)) {
    return Result.fail(updatedDecoded.failure);
  }

  const updated = updatedDecoded.success;

  events.audits.push({
    action: "time_record.void",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { workDate: utcToDateOnly(owned.workDate) },
    outcome: "done",
    targetId: updated.slug,
    targetType: "time_record",
  });

  return Result.succeed({
    slug: updated.slug,
    status: updated.status,
    submittedAt: null,
    workDate: utcToDateOnly(updated.workDate),
  });
};

const submitRecordImpl = async (
  db: Database,
  input: Parameters<TimeRecordRepositoryContract["submitRecord"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const ownedRow = await tx.orm.public.TimeRecord.select(
    "id",
    "slug",
    "status",
    "workDate"
  )
    .where({ slug: input.slug, studentId })
    .where((record) => record.status.neq("voided"))
    .first();

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(
    timeOwnedActionRowSchema,
    withWorkDate(ownedRow)
  );

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = editableSubmitOwnerOrThrow(ownedDecoded.success);

  const placementRecord = await tx.orm.public.TimeRecord.select("placementId")
    .where({ id: owned.id })
    .first();

  if (placementRecord !== null) {
    await assertRecordingAllowedOnDates(tx, {
      dates: [utcToDateOnly(owned.workDate)],
      placementId: placementRecord.placementId,
    });
  }

  const submittedAt = new Date();

  const updatedRow = await tx.orm.public.TimeRecord.where({ id: owned.id })
    .select("slug", "status", "submittedAt", "workDate")
    .updateFirst({ status: "submitted", submittedAt });

  if (updatedRow === null) {
    throw notFoundError("time_record");
  }

  const updatedDecoded = decodeRowResult(
    timeActionRowSchema,
    withWorkDate(updatedRow)
  );

  if (Result.isFailure(updatedDecoded)) {
    return Result.fail(updatedDecoded.failure);
  }

  const updated = updatedDecoded.success;

  events.audits.push({
    action: "time_record.submit",
    actorId: input.actorId,
    actorRole: "student",
    metadata: { workDate: utcToDateOnly(owned.workDate) },
    outcome: "done",
    targetId: updated.slug,
    targetType: "time_record",
  });

  return Result.succeed({
    slug: updated.slug,
    status: updated.status,
    submittedAt:
      updated.submittedAt === null ? null : updated.submittedAt.toISOString(),
    workDate: utcToDateOnly(updated.workDate),
  });
};

const reviewRecordRowFields = [
  "breakMinutes",
  "renderedMinutes",
  "reviewReason",
  "reviewedAt",
  "slug",
  "status",
  "submittedAt",
  "timeIn",
  "timeOut",
  "updatedAt",
  "workDate",
] as const;

const reviewQuery = (client: PrismaDatabaseClient) =>
  client.orm.public.TimeRecord.select(
    "breakMinutes",
    "id",
    "renderedMinutes",
    "reviewReason",
    "reviewedAt",
    "slug",
    "status",
    "submittedAt",
    "timeIn",
    "timeOut",
    "updatedAt",
    "workDate"
  ).include("placement", (placement: IncludeRefinement<"Placement">) =>
    placement.include("enrollment").include("section").include("student")
  );

type ReviewRecord = ResultType<ReturnType<typeof reviewQuery>>;

interface ReviewValues {
  readonly breakMinutes: number;
  readonly renderedMinutes: number;
  readonly status: TimeRecordStatus;
  readonly timeIn: Date;
  readonly timeOut: Date;
  readonly workDate: Date;
}

const hasCorrectionValue = <A>(value: A | null | undefined): value is A =>
  value !== undefined && value !== null;

const parseCorrectionTime = (
  value: string,
  kind: "in" | "out",
  workDateText: string
) => {
  const trimmed = value.trim();

  if (/^\d{4}-\d{2}-\d{2}T/u.test(trimmed)) {
    const parsed = new Date(trimmed);

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  } else {
    const minutes = parseClockToMinutes(trimmed);

    if (minutes !== null) {
      return dateTimeFor(workDateText, minutes);
    }
  }

  throw validationError(
    kind === "in" ? "time_start_invalid" : "time_end_invalid"
  );
};

const correctionTimeRange = (input: {
  correction: TimeReviewCorrectionInput | null;
  timeIn: Date;
  timeOut: Date;
}) => {
  if (input.timeOut.getTime() > input.timeIn.getTime()) {
    return { timeIn: input.timeIn, timeOut: input.timeOut };
  }

  const { correction } = input;

  const clockOnly =
    hasCorrectionValue(correction?.timeIn) &&
    hasCorrectionValue(correction?.timeOut) &&
    !correction.timeIn.includes("T") &&
    !correction.timeOut.includes("T");

  if (!clockOnly) {
    throw validationError("time_end_after_start");
  }

  return {
    timeIn: input.timeIn,
    timeOut: new Date(input.timeOut.getTime() + 86_400_000),
  };
};

const correctionChangesRendered = (
  correction: TimeReviewCorrectionInput | null
) =>
  correction !== null &&
  (hasCorrectionValue(correction.breakMinutes) ||
    hasCorrectionValue(correction.renderedMinutes) ||
    hasCorrectionValue(correction.timeIn) ||
    hasCorrectionValue(correction.timeOut) ||
    hasCorrectionValue(correction.workDate) ||
    hasCorrectionValue(correction.startTime) ||
    hasCorrectionValue(correction.endTime));

const correctedRenderedMinutes = (input: {
  breakMinutes: number;
  correction: TimeReviewCorrectionInput | null;
  timeIn: Date;
  timeOut: Date;
}) => {
  const durationMinutes = Math.max(
    0,
    Math.round((input.timeOut.getTime() - input.timeIn.getTime()) / 60_000)
  );

  if (input.breakMinutes >= durationMinutes && durationMinutes > 0) {
    throw validationError("time_break_too_large");
  }

  const rendered = input.correction?.renderedMinutes;

  if (!hasCorrectionValue(rendered)) {
    return Math.max(0, durationMinutes - input.breakMinutes);
  }

  if (!Number.isInteger(rendered) || rendered < 0) {
    throw validationError("time_record_invalid");
  }

  return rendered;
};

const correctedStatus = (
  current: TimeRecordStatus,
  correction: TimeReviewCorrectionInput | null
) => {
  const requested = correction?.status;

  if (!hasCorrectionValue(requested)) {
    return current;
  }

  if (!timeRecordStatuses.some((candidate) => candidate === requested)) {
    throw validationError("time_record_invalid");
  }

  return requested;
};

const shiftedWorkDateValues = (input: {
  correction: TimeReviewCorrectionInput;
  record: ReviewRecord;
  timeIn: Date;
  timeOut: Date;
}) => {
  const { correction, record, timeIn, timeOut } = input;

  const recordWorkDate = dateOf(record.workDate);

  if (!hasCorrectionValue(correction.workDate)) {
    return { timeIn, timeOut, workDate: recordWorkDate };
  }

  if (!isValidDateOnly(correction.workDate)) {
    throw validationError("time_work_date_invalid");
  }

  const workDate = dateOnlyToUtc(correction.workDate);
  const delta = workDate.getTime() - recordWorkDate.getTime();

  return {
    timeIn: hasCorrectionValue(correction.timeIn)
      ? timeIn
      : new Date(timeIn.getTime() + delta),
    timeOut: hasCorrectionValue(correction.timeOut)
      ? timeOut
      : new Date(timeOut.getTime() + delta),
    workDate,
  };
};

const reviewValuesOf = (
  record: ReviewRecord,
  correction: TimeReviewCorrectionInput | null
) => {
  const {
    breakMinutes: recordBreakMinutes,
    renderedMinutes: recordRenderedMinutes,
    status: recordStatus,
    timeIn: recordTimeIn,
    timeOut: recordTimeOut,
  } = record;

  const recordWorkDate = dateOf(record.workDate);

  let workDate = recordWorkDate;
  let timeIn = recordTimeIn;
  let timeOut = recordTimeOut;

  if (correction !== null) {
    const shifted = shiftedWorkDateValues({
      correction,
      record,
      timeIn,
      timeOut,
    });

    const {
      timeIn: shiftedTimeIn,
      timeOut: shiftedTimeOut,
      workDate: shiftedWorkDate,
    } = shifted;

    workDate = shiftedWorkDate;
    timeIn = shiftedTimeIn;
    timeOut = shiftedTimeOut;

    const workDateText = utcToDateOnly(workDate);

    if (hasCorrectionValue(correction.timeIn)) {
      timeIn = parseCorrectionTime(correction.timeIn, "in", workDateText);
    }

    if (hasCorrectionValue(correction.timeOut)) {
      timeOut = parseCorrectionTime(correction.timeOut, "out", workDateText);
    }
  }

  const range = correctionTimeRange({ correction, timeIn, timeOut });
  const breakMinutes = correction?.breakMinutes ?? recordBreakMinutes;

  if (breakMinutes < 0) {
    throw validationError("time_break_negative");
  }

  const computedRendered = correctedRenderedMinutes({
    breakMinutes,
    correction,
    timeIn: range.timeIn,
    timeOut: range.timeOut,
  });

  const renderedMinutes = correctionChangesRendered(correction)
    ? computedRendered
    : (recordRenderedMinutes ?? computedRendered);

  return {
    breakMinutes,
    renderedMinutes,
    status: correctedStatus(recordStatus, correction),
    timeIn: range.timeIn,
    timeOut: range.timeOut,
    workDate,
  } satisfies ReviewValues;
};

const finalReviewStatus = (input: {
  correctionStatus: TimeRecordStatus;
  decision: "approve" | "correct" | "return";
}) => {
  if (input.decision === "approve") {
    return "approved";
  }

  if (input.decision === "return") {
    return "needs_revision";
  }

  return input.correctionStatus;
};

const reviewReasonFor = (input: {
  decision: "approve" | "correct" | "return";
  previousReason: string | null;
  reason: string;
  status: TimeRecordStatus;
}) => {
  if (input.decision === "approve") {
    return null;
  }

  if (input.reason.length > 0) {
    return input.reason;
  }

  if (input.status === "approved") {
    return null;
  }

  return input.previousReason;
};

const reviewActionFor = (decision: "approve" | "correct" | "return") => {
  if (decision === "approve") {
    return "time_record.approve";
  }

  if (decision === "return") {
    return "time_record.return";
  }

  return "time_record.correct";
};

const reviewNoticeFor = (input: {
  decision: "approve" | "correct" | "return";
  reason: string;
  requirementName: string;
  status: TimeRecordStatus;
}) => {
  if (input.decision === "return" || input.status === "needs_revision") {
    return {
      template: studentNoticeTemplates.requirementReturned,
      variables: {
        reason:
          input.reason.length > 0
            ? input.reason
            : "Review the returned time record.",
        requirementName: input.requirementName,
      },
    };
  }

  return {
    template: studentNoticeTemplates.requirementReviewed,
    variables: {
      requirementName: input.requirementName,
      status: input.status.replaceAll("_", " "),
    },
  };
};

const reviewedRecordFor = async (
  tx: TransactionClient,
  input: {
    actorId: bigint;
    slug: string;
  }
) => {
  const record = await reviewQuery(tx).where({ slug: input.slug }).first();

  if (record === null) {
    throw notFoundError("time_record");
  }

  const { placement } = record;

  if (placement === null || placement.adviserId !== input.actorId) {
    throw notFoundError("time_record");
  }

  const assigned = await hasActiveAdviserAssignment(tx, {
    adviserId: input.actorId,
    programId: placement.programId,
    sectionId: placement.sectionId,
    termId: placement.enrollment?.termId ?? placement.section?.termId ?? null,
  });

  if (!assigned) {
    throw notFoundError("time_record");
  }

  return record;
};

const reviewRecordImpl = async (
  db: Database,
  input: Parameters<TimeRecordRepositoryContract["reviewRecord"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const actorId = requireBigInt(input.actor.userId, "student_record_missing");

  const record = await reviewedRecordFor(tx, {
    actorId,
    slug: input.slug,
  });

  const { placement } = record;

  if (placement === null) {
    throw notFoundError("time_record");
  }

  if (record.status === "voided") {
    throw timeRecordLocked(record.status);
  }

  const reason = input.reason.trim();

  if (input.decision === "return" && reason.length < 5) {
    throw validationError("reason_too_short");
  }

  if (
    (input.decision === "approve" || input.decision === "return") &&
    record.status !== "submitted"
  ) {
    throw timeRecordLocked(record.status);
  }

  const values = reviewValuesOf(record, input.correction);

  const status = finalReviewStatus({
    correctionStatus: values.status,
    decision: input.decision,
  });

  const reviewReason = reviewReasonFor({
    decision: input.decision,
    previousReason: record.reviewReason,
    reason,
    status,
  });

  const now = new Date();

  const updatedRow = await tx.orm.public.TimeRecord.where({ id: record.id })
    .select(...reviewRecordRowFields)
    .updateFirst({
      breakMinutes: values.breakMinutes,
      renderedMinutes: values.renderedMinutes,
      reviewReason,
      reviewedAt: now,
      reviewedById: actorId,
      status,
      timeIn: values.timeIn,
      timeOut: values.timeOut,
      workDate: dateTextOf(values.workDate),
    });

  if (updatedRow === null) {
    throw notFoundError("time_record");
  }

  const updatedView = recordRowOf(updatedRow);

  if (Result.isFailure(updatedView)) {
    return Result.fail(updatedView.failure);
  }

  const workDateText = utcToDateOnly(values.workDate);

  if (placement.student === null) {
    throw notFoundError("time_record");
  }

  events.audits.push({
    action: reviewActionFor(input.decision),
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    metadata: {
      breakMinutes: values.breakMinutes,
      newStatus: status,
      previousStatus: record.status,
      renderedMinutes: values.renderedMinutes,
      timeIn: formatClockTime(minutesOfUtcDate(values.timeIn)),
      timeOut: formatClockTime(minutesOfUtcDate(values.timeOut)),
      workDate: workDateText,
    },
    outcome: "done",
    reason: reason.length > 0 ? reason : null,
    targetId: record.slug,
    targetType: "time_record",
  });

  const requirementName = `time record for ${workDateText}`;

  const notice = reviewNoticeFor({
    decision: input.decision,
    reason,
    requirementName,
    status,
  });

  events.notices.push({
    recipient: {
      email: placement.student.email,
      userId: String(placement.student.id),
    },
    relatedId: record.slug,
    relatedType: "time_record",
    template: notice.template,
    variables: notice.variables,
  });

  return Result.succeed({
    auditEvents: events.audits,
    noticeEvents: events.notices,
    placementId: placement.slug,
    record: updatedView.success,
  });
};

const readContextImpl = async (
  db: Database,
  input: Parameters<TimeRecordRepositoryContract["readContext"]>[0]
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementRow = await placementQuery(db)
    .orderBy((placement) => placement.confirmedAt.desc())
    .where({ studentId })
    .first();

  const placementResult =
    placementRow === null
      ? Result.succeed(null)
      : decodeRowResult(
          timePlacementRecordSchema,
          placementRecordOf(placementRow)
        );

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const dailyLimitMinutes =
    placementRow?.dailyLimitMinutesSnapshot ?? defaultDailyLimitMinutes;

  const latestRow = await db.orm.public.TimeRecord.select(
    "breakMinutes",
    "timeIn",
    "timeOut",
    "workDate"
  )
    .orderBy([
      (record) => record.workDate.desc(),
      (record) => record.timeIn.desc(),
    ])
    .where({ studentId })
    .where((record) => record.status.neq("voided"))
    .with(
      (query) =>
        placement !== null &&
        query.where((record) => record.placementId.eq(placement.id))
    )
    .first();

  const latestResult =
    latestRow === null
      ? Result.succeed(null)
      : decodeRowResult(latestTimeRecordRowSchema, withWorkDate(latestRow));

  if (Result.isFailure(latestResult)) {
    return Result.fail(latestResult.failure);
  }

  const latest = latestResult.success;

  const placementViewResult =
    placementRow === null
      ? Result.succeed(null)
      : placementViewOf(placementRow);

  return Result.map(
    Result.all({ view: placementViewResult }),
    ({ view }) =>
      ({
        dailyLimitMinutes,
        latestRecord:
          latest === null
            ? null
            : {
                breakMinutes: latest.breakMinutes,
                timeIn: formatClockTime(minutesOfUtcDate(latest.timeIn)),
                timeOut: formatClockTime(minutesOfUtcDate(latest.timeOut)),
                workDate: utcToDateOnly(latest.workDate),
              },
        placement: view,
      }) satisfies TimeContextRead
  );
};

const buildPrismaTimeRecordRepository = (db: Database) =>
  ({
    listPlacementRecords: (input) =>
      dbResultCall("read_time_records", async () => {
        const placementId = requireBigInt(
          input.placementId,
          "placement_record_missing"
        );

        const placement = await db.orm.public.Placement.select(
          "dailyLimitMinutesSnapshot"
        )
          .where({ id: placementId })
          .first();

        const dailyLimitMinutes =
          placement?.dailyLimitMinutesSnapshot ?? defaultDailyLimitMinutes;

        const rows = await db.orm.public.TimeRecord.select(
          "breakMinutes",
          "renderedMinutes",
          "reviewReason",
          "reviewedAt",
          "slug",
          "status",
          "submittedAt",
          "timeIn",
          "timeOut",
          "updatedAt",
          "workDate"
        )
          .orderBy([
            (record) => record.workDate.desc(),
            (record) => record.timeIn.desc(),
          ])
          .where({ placementId })
          .where((record) => record.status.neq("voided"))
          .limit(200)
          .all();

        return Result.map(Result.all(rows.map(recordRowOf)), (records) =>
          records.map((record) => ({
            ...record,
            excessMinutes: Math.max(
              0,
              record.renderedMinutes - dailyLimitMinutes
            ),
          }))
        );
      }),

    listWeek: (input) =>
      dbResultCall("read_time_records", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const placementId = requireBigInt(
          input.placementId,
          "placement_record_missing"
        );

        const rows = await db.orm.public.TimeRecord.select(
          "breakMinutes",
          "renderedMinutes",
          "reviewReason",
          "reviewedAt",
          "slug",
          "status",
          "submittedAt",
          "timeIn",
          "timeOut",
          "updatedAt",
          "workDate"
        )
          .orderBy([
            (record) => record.workDate.asc(),
            (record) => record.timeIn.asc(),
          ])
          .where({ placementId, studentId })
          .where((record) => record.status.neq("voided"))
          .where((record) => record.workDate.gte(input.weekStart))
          .where((record) => record.workDate.lte(input.weekEnd))
          .all();

        return Result.all(rows.map(recordRowOf));
      }),

    readContext: (input) =>
      dbResultCall(
        "read_time_records",
        async () => await readContextImpl(db, input)
      ),
    reviewRecord: (input) =>
      dbResultCall("save_time_record", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await reviewRecordImpl(db, input, events),
          (outcome) => outcome
        );
      }),
    saveRecord: (input) =>
      dbResultCall<TimeSaveResult>("save_time_record", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(
            db,
            async (tx) => await saveRecordOnClient(tx, input, events)
          ),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),

    submitRecord: (input) =>
      dbResultCall("submit_time_record", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await submitRecordImpl(db, input, events),
          (outcome) => ({
            ...outcome,
            auditEvents: events.audits,
          })
        );
      }),
    voidRecord: (input) =>
      dbResultCall("discard_time_record", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await voidRecordImpl(db, input, events),
          (outcome) => ({
            ...outcome,
            auditEvents: events.audits,
          })
        );
      }),
  }) satisfies TimeRecordRepositoryContract;

export const createPrismaTimeRecordRepository = () =>
  repositoryOnActiveDatabase(buildPrismaTimeRecordRepository);
