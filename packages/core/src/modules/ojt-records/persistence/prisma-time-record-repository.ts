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
  SavedTimeRecordView,
  TimeContextRead,
  TimePlacementView,
  TimeRecordRepositoryContract,
  TimeRecordRowView,
  TimeSaveInput,
  TimeSaveResult,
} from "@core/modules/ojt-records/application/ports/time-record-repository";
import {
  dateOnlyToUtc,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import {
  formatClockTime,
  isEditableTimeRecordStatus,
  minutesOfUtcDate,
  parseDailyLimitValue,
} from "@core/modules/ojt-records/domain/time-record";
import type {
  DailyLimitSetting,
  DayComputation,
} from "@core/modules/ojt-records/domain/time-record";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect, Option, Result, Schema } from "effect";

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

const timeRecordLocked = (status: string) => {
  if (
    status === "submitted" ||
    status === "approved" ||
    status === "rejected" ||
    status === "voided"
  ) {
    return conflictError("time_record_locked", { status });
  }

  return conflictError("time_record_locked", { status });
};

const placementSelect = {
  adviser: { select: { name: true } },
  adviserId: true,
  company: { select: { registeredName: true } },
  companyId: true,
  id: true,
  officialCompletionDate: true,
  officialStartDate: true,
  positionTitle: true,
  schedule: true,
  slug: true,
  status: true,
  studentId: true,
} as const;

interface PlacementRecord {
  adviser: { name: string | null } | null;
  adviserId: bigint | null;
  company: { registeredName: string };
  companyId: bigint;
  id: bigint;
  officialCompletionDate: Date | null;
  officialStartDate: Date | null;
  positionTitle: string;
  schedule: string | null;
  slug: string;
  status: string;
  studentId: bigint;
}

const placementViewOf = (rowInput: PlacementRecord) =>
  Result.map(
    decodeRowResult(timePlacementRecordSchema, rowInput),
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
  workDate: Date;
}) =>
  Result.map(
    decodeRowResult(timeRecordRowSchema, rowInput),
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
    workDate: Date;
  },
  day: DayComputation
) =>
  Result.map(
    decodeRowResult(savedTimeRecordRowSchema, rowInput),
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

const dailyLimitSettingOf = (value: Prisma.JsonValue | undefined) => {
  const numberValue = Schema.decodeUnknownOption(Schema.Finite)(value);

  if (Option.isSome(numberValue)) {
    const setting: DailyLimitSetting = {
      kind: "number",
      minutes: numberValue.value,
    };

    return setting;
  }

  const textValue = Schema.decodeUnknownOption(Schema.String)(value);

  if (Option.isSome(textValue)) {
    const setting: DailyLimitSetting = {
      kind: "text",
      text: textValue.value,
    };

    return setting;
  }

  const objectValue = Schema.decodeUnknownOption(
    Schema.Struct({ minutes: Schema.Finite })
  )(value);

  if (Option.isSome(objectValue)) {
    const setting: DailyLimitSetting = {
      kind: "object",
      minutes: objectValue.value.minutes,
    };

    return setting;
  }

  const missing: DailyLimitSetting = { kind: "missing" };

  return missing;
};

const dailyLimitFor = async (client: TransactionClient | Database) => {
  const setting = await client.systemSetting.findUnique({
    select: { settingValue: true },
    where: { settingKey: "hours.daily_limit" },
  });

  return parseDailyLimitValue(dailyLimitSettingOf(setting?.settingValue));
};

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

  const existingRow = await tx.timeRecord.findFirst({
    select: { workDate: true },
    where: {
      placementId,
      status: { not: "voided" },
      studentId,
      workDate,
    },
  });

  if (existingRow === null) {
    return Result.succeed(null);
  }

  const decoded = decodeRowResult(workDateRowSchema, existingRow);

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
  const rowInput = await tx.timeRecord.create({
    data: {
      breakMinutes: day.breakMinutes,
      placementId,
      renderedMinutes: day.renderedMinutes,
      slug: randomUUID(),
      status: "draft",
      studentId,
      timeIn: dateTimeFor(day.date, day.timeInMinutes),
      timeOut: dateTimeFor(day.date, day.timeOutMinutes),
      workDate: dateOnlyToUtc(day.date),
    },
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      slug: true,
      status: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
  });

  const decoded = decodeRowResult(savedTimeRecordRowSchema, rowInput);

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
  const ownedRow = await tx.timeRecord.findFirst({
    select: {
      breakMinutes: true,
      id: true,
      renderedMinutes: true,
      slug: true,
      status: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: {
      placementId,
      slug: entryId,
      status: { not: "voided" },
      studentId,
    },
  });

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(ownedTimeRecordRowSchema, ownedRow);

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

  const duplicate = await tx.timeRecord.findFirst({
    select: { slug: true },
    where: {
      id: { not: owned.id },
      placementId,
      status: { not: "voided" },
      studentId,
      workDate: dateOnlyToUtc(day.date),
    },
  });

  if (duplicate !== null) {
    const duplicateDecoded = decodeRowResult(slugRowSchema, duplicate);

    if (Result.isFailure(duplicateDecoded)) {
      return Result.fail(duplicateDecoded.failure);
    }

    throw conflictError("time_date_taken");
  }

  const updatedRow = await tx.timeRecord.update({
    data: {
      breakMinutes: day.breakMinutes,
      renderedMinutes: day.renderedMinutes,
      timeIn: dateTimeFor(day.date, day.timeInMinutes),
      timeOut: dateTimeFor(day.date, day.timeOutMinutes),
      workDate: dateOnlyToUtc(day.date),
    },
    select: {
      breakMinutes: true,
      renderedMinutes: true,
      slug: true,
      status: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: { id: owned.id },
  });

  const updatedDecoded = decodeRowResult(savedTimeRecordRowSchema, updatedRow);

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

  const placementRow = await tx.placement.findFirst({
    select: placementSelect,
    where: {
      id: placementId,
      status: { in: ["pending_requirements", "pending_deployment", "active"] },
      studentId,
    },
  });

  if (placementRow === null) {
    throw conflictError("time_placement_inactive");
  }

  await assertRecordingAllowedOnDates(tx, {
    dates: input.days.map((day) => day.date),
    placementId,
  });

  const placementDecoded = decodeRowResult(
    timePlacementRecordSchema,
    placementRow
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

  const ownedRow = await tx.timeRecord.findFirst({
    select: {
      id: true,
      slug: true,
      status: true,
      workDate: true,
    },
    where: {
      slug: input.slug,
      status: { not: "voided" },
      studentId,
    },
  });

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(timeOwnedActionRowSchema, ownedRow);

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = ownedDecoded.success;

  if (!isEditableTimeRecordStatus(owned.status)) {
    throw timeRecordLocked(owned.status);
  }

  const updatedRow = await tx.timeRecord.update({
    data: { status: "voided" },
    select: { slug: true, status: true, workDate: true },
    where: { id: owned.id },
  });

  const updatedDecoded = decodeRowResult(timeVoidedRowSchema, updatedRow);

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

  const ownedRow = await tx.timeRecord.findFirst({
    select: {
      id: true,
      slug: true,
      status: true,
      workDate: true,
    },
    where: {
      slug: input.slug,
      status: { not: "voided" },
      studentId,
    },
  });

  if (ownedRow === null) {
    throw notFoundError("time_record");
  }

  const ownedDecoded = decodeRowResult(timeOwnedActionRowSchema, ownedRow);

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = editableSubmitOwnerOrThrow(ownedDecoded.success);

  const placementRecord = await tx.timeRecord.findFirst({
    select: { placementId: true },
    where: { id: owned.id },
  });

  if (placementRecord !== null) {
    await assertRecordingAllowedOnDates(tx, {
      dates: [utcToDateOnly(owned.workDate)],
      placementId: placementRecord.placementId,
    });
  }

  const submittedAt = new Date();

  const updatedRow = await tx.timeRecord.update({
    data: { status: "submitted", submittedAt },
    select: {
      slug: true,
      status: true,
      submittedAt: true,
      workDate: true,
    },
    where: { id: owned.id },
  });

  const updatedDecoded = decodeRowResult(timeActionRowSchema, updatedRow);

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

const readContextImpl = async (
  db: Database,
  input: Parameters<TimeRecordRepositoryContract["readContext"]>[0]
) => {
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementRow = await db.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { studentId },
  });

  const placementResult =
    placementRow === null
      ? Result.succeed(null)
      : decodeRowResult(timePlacementRecordSchema, placementRow);

  if (Result.isFailure(placementResult)) {
    return Result.fail(placementResult.failure);
  }

  const placement = placementResult.success;

  const dailyLimitMinutes = await dailyLimitFor(db);

  const latestWhere: Prisma.TimeRecordWhereInput = {
    status: { not: "voided" },
    studentId,
  };

  const scopedLatestWhere =
    placement === null
      ? latestWhere
      : { ...latestWhere, placementId: placement.id };

  const latestRow = await db.timeRecord.findFirst({
    orderBy: [{ workDate: "desc" }, { timeIn: "desc" }],
    select: {
      breakMinutes: true,
      timeIn: true,
      timeOut: true,
      workDate: true,
    },
    where: scopedLatestWhere,
  });

  const latestResult =
    latestRow === null
      ? Result.succeed(null)
      : decodeRowResult(latestTimeRecordRowSchema, latestRow);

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

        const rows = await db.timeRecord.findMany({
          orderBy: [{ workDate: "asc" }, { timeIn: "asc" }],
          select: {
            breakMinutes: true,
            renderedMinutes: true,
            reviewReason: true,
            reviewedAt: true,
            slug: true,
            status: true,
            submittedAt: true,
            timeIn: true,
            timeOut: true,
            updatedAt: true,
            workDate: true,
          },
          where: {
            placementId,
            status: { not: "voided" },
            studentId,
            workDate: {
              gte: dateOnlyToUtc(input.weekStart),
              lte: dateOnlyToUtc(input.weekEnd),
            },
          },
        });

        return Result.all(rows.map(recordRowOf));
      }),

    readContext: (input) =>
      dbResultCall(
        "read_time_records",
        async () => await readContextImpl(db, input)
      ),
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
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
    voidRecord: (input) =>
      dbResultCall("discard_time_record", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await voidRecordImpl(db, input, events),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
  }) satisfies TimeRecordRepositoryContract;

export const createPrismaTimeRecordRepository = () =>
  repositoryOnActiveDatabase(buildPrismaTimeRecordRepository);
