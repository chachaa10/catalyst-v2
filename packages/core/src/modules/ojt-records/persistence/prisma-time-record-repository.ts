import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { appendAuditRow } from "@core/modules/audit/audit.public";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  SavedTimeRecordView,
  TimeActionRecord,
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
import type { DayComputation } from "@core/modules/ojt-records/domain/time-record";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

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

const placementViewOf = (rowInput: PlacementRecord): TimePlacementView => {
  const row = decodeRow(timePlacementRecordSchema, rowInput);

  return {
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
  };
};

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
}): TimeRecordRowView => {
  const row = decodeRow(timeRecordRowSchema, rowInput);

  return {
    breakMinutes: row.breakMinutes,
    excessMinutes: 0,
    renderedMinutes: row.renderedMinutes ?? 0,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt === null ? null : row.reviewedAt.toISOString(),
    slug: row.slug,
    status: row.status,
    submittedAt:
      row.submittedAt === null ? null : row.submittedAt.toISOString(),
    timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
    timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
    updatedAt: row.updatedAt.toISOString(),
    workDate: utcToDateOnly(row.workDate),
  };
};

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
): SavedTimeRecordView => {
  const row = decodeRow(savedTimeRecordRowSchema, rowInput);

  return {
    breakMinutes: row.breakMinutes,
    excessMinutes: day.excessMinutes,
    offSchedule: day.offSchedule,
    renderedMinutes: row.renderedMinutes ?? day.renderedMinutes,
    slug: row.slug,
    status: row.status,
    timeIn: formatClockTime(minutesOfUtcDate(row.timeIn)),
    timeOut: formatClockTime(minutesOfUtcDate(row.timeOut)),
    workDate: utcToDateOnly(row.workDate),
  };
};

const dailyLimitFor = async (
  client: TransactionClient | Database
): Promise<number> => {
  const setting = await client.systemSetting.findUnique({
    select: { settingValue: true },
    where: { settingKey: "hours.daily_limit" },
  });

  return parseDailyLimitValue(setting?.settingValue ?? null);
};

const appendDayExplanations = async (
  tx: TransactionClient,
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
    await appendAuditRow(tx, {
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
    await appendAuditRow(tx, {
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

const writeCreatedDays = async (
  tx: TransactionClient,
  studentId: bigint,
  placementId: bigint,
  input: TimeSaveInput
): Promise<SavedTimeRecordView[]> => {
  const saved: SavedTimeRecordView[] = [];

  for (const day of input.days) {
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

    if (
      existingRow !== null &&
      decodeRow(workDateRowSchema, existingRow).workDate.getTime() ===
        workDate.getTime()
    ) {
      throw conflictError("time_date_taken");
    }
  }

  for (const day of input.days) {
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

    const row = decodeRow(savedTimeRecordRowSchema, rowInput);

    await appendAuditRow(tx, {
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
    await appendDayExplanations(tx, {
      actorId: input.actorId,
      dailyLimitMinutes: input.dailyLimitMinutes,
      day,
      excessExplanation: input.excessExplanation,
      offScheduleExplanation: input.offScheduleExplanation,
      slug: row.slug,
    });
    saved.push(savedViewOf(row, day));
  }

  return saved;
};

const buildPrismaTimeRecordRepository = (
  db: Database
): TimeRecordRepositoryContract => ({
  listWeek: (input) =>
    Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, "read_time_records"),
      try: async () => {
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

        return rows.map(recordRowOf);
      },
    }),

  readContext: (input) =>
    Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, "read_time_records"),
      try: async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const placementRow = await db.placement.findFirst({
          orderBy: { confirmedAt: "desc" },
          select: placementSelect,
          where: { studentId },
        });

        const placement =
          placementRow === null
            ? null
            : decodeRow(timePlacementRecordSchema, placementRow);

        const dailyLimitMinutes = await dailyLimitFor(db);

        const latestRow = await db.timeRecord.findFirst({
          orderBy: [{ workDate: "desc" }, { timeIn: "desc" }],
          select: {
            breakMinutes: true,
            timeIn: true,
            timeOut: true,
            workDate: true,
          },
          where: {
            ...(placement === null ? {} : { placementId: placement.id }),
            status: { not: "voided" },
            studentId,
          },
        });

        const latest =
          latestRow === null
            ? null
            : decodeRow(latestTimeRecordRowSchema, latestRow);

        const context: TimeContextRead = {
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
          placement: placement === null ? null : placementViewOf(placement),
        };

        return context;
      },
    }),

  saveRecord: (input) =>
    Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, "save_time_record"),
      try: async () =>
        await runOnClient(db, async (tx) => {
          const studentId = requireBigInt(
            input.actorId,
            "student_record_missing"
          );

          const placementId = requireBigInt(
            input.placementId,
            "placement_record_missing"
          );

          const placementRow = await tx.placement.findFirst({
            select: placementSelect,
            where: { id: placementId, status: "active", studentId },
          });

          if (placementRow === null) {
            throw conflictError("time_placement_inactive");
          }

          const placement = decodeRow(timePlacementRecordSchema, placementRow);

          if (input.days.length === 0) {
            throw validationError("time_intervals_required");
          }

          if (input.entryId === null) {
            const records = await writeCreatedDays(
              tx,
              studentId,
              placement.id,
              input
            );

            const result: TimeSaveResult = {
              created: true,
              previous: null,
              records,
            };

            return result;
          }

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
              placementId: placement.id,
              slug: input.entryId,
              status: { not: "voided" },
              studentId,
            },
          });

          if (ownedRow === null) {
            throw notFoundError("time_record");
          }

          const owned = decodeRow(ownedTimeRecordRowSchema, ownedRow);

          if (!isEditableTimeRecordStatus(owned.status)) {
            throw timeRecordLocked(owned.status);
          }

          const day = input.days[0];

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
              placementId: placement.id,
              status: { not: "voided" },
              studentId,
              workDate: dateOnlyToUtc(day.date),
            },
          });

          if (duplicate !== null) {
            decodeRow(slugRowSchema, duplicate);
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

          const updated = decodeRow(savedTimeRecordRowSchema, updatedRow);

          await appendAuditRow(tx, {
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
          await appendDayExplanations(tx, {
            actorId: input.actorId,
            dailyLimitMinutes: input.dailyLimitMinutes,
            day,
            excessExplanation: input.excessExplanation,
            offScheduleExplanation: input.offScheduleExplanation,
            slug: updated.slug,
          });

          const result: TimeSaveResult = {
            created: false,
            previous: {
              breakMinutes: owned.breakMinutes,
              renderedMinutes: owned.renderedMinutes ?? 0,
              status: owned.status,
              timeIn: formatClockTime(minutesOfUtcDate(owned.timeIn)),
              timeOut: formatClockTime(minutesOfUtcDate(owned.timeOut)),
            },
            records: [savedViewOf(updated, day)],
          };

          return result;
        }),
    }),

  submitRecord: (input) =>
    Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, "submit_time_record"),
      try: async () =>
        await runOnClient(db, async (tx) => {
          const studentId = requireBigInt(
            input.actorId,
            "student_record_missing"
          );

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

          const owned = decodeRow(timeOwnedActionRowSchema, ownedRow);

          if (!isEditableTimeRecordStatus(owned.status)) {
            if (owned.status === "submitted") {
              throw conflictError("time_record_already_submitted");
            }

            throw timeRecordLocked(owned.status);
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

          const updated = decodeRow(timeActionRowSchema, updatedRow);

          await appendAuditRow(tx, {
            action: "time_record.submit",
            actorId: input.actorId,
            actorRole: "student",
            metadata: { workDate: utcToDateOnly(owned.workDate) },
            outcome: "done",
            targetId: updated.slug,
            targetType: "time_record",
          });

          const result: TimeActionRecord = {
            slug: updated.slug,
            status: updated.status,
            submittedAt:
              updated.submittedAt === null
                ? null
                : updated.submittedAt.toISOString(),
            workDate: utcToDateOnly(updated.workDate),
          };

          return result;
        }),
    }),

  voidRecord: (input) =>
    Effect.tryPromise({
      catch: (cause) => asOjtRecordsError(cause, "discard_time_record"),
      try: async () =>
        await runOnClient(db, async (tx) => {
          const studentId = requireBigInt(
            input.actorId,
            "student_record_missing"
          );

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

          const owned = decodeRow(timeOwnedActionRowSchema, ownedRow);

          if (!isEditableTimeRecordStatus(owned.status)) {
            throw timeRecordLocked(owned.status);
          }

          const updatedRow = await tx.timeRecord.update({
            data: { status: "voided" },
            select: { slug: true, status: true, workDate: true },
            where: { id: owned.id },
          });

          const updated = decodeRow(timeVoidedRowSchema, updatedRow);

          await appendAuditRow(tx, {
            action: "time_record.void",
            actorId: input.actorId,
            actorRole: "student",
            metadata: { workDate: utcToDateOnly(owned.workDate) },
            outcome: "done",
            targetId: updated.slug,
            targetType: "time_record",
          });

          const result: TimeActionRecord = {
            slug: updated.slug,
            status: updated.status,
            submittedAt: null,
            workDate: utcToDateOnly(updated.workDate),
          };

          return result;
        }),
    }),
});

export const createPrismaTimeRecordRepository = () =>
  repositoryOnActiveDatabase(buildPrismaTimeRecordRepository);
