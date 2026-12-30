import { randomUUID } from "node:crypto";

import type {
  Database,
  DatabaseClient,
  ModelAccessor,
  PostgresClient,
} from "@catalyst-v2/db";
import {
  ojtRecordsConflictError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
} from "@core/modules/ojt-records/application/ojt-records-errors";
import type { OjtRecordsValidationReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import type {
  JournalRepositoryContract,
  JournalWorkspaceRead,
} from "@core/modules/ojt-records/application/ports/journal-repository";
import type { RecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import { createRecordedEvents } from "@core/modules/ojt-records/application/ports/recorded-events";
import {
  dateOnlyToUtc,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import { toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import { Effect, Result } from "effect";

import {
  idRowSchema,
  journalDeleteRowSchema,
  journalEntryRowSchema,
  journalExistingRowSchema,
  journalOwnedRowSchema,
  journalPlacementRecordSchema,
} from "./ojt-records-row-schemas";
import { asOjtRecordsError } from "./persistence-errors";

const conflictError = ojtRecordsConflictError;
const notFoundError = ojtRecordsNotFoundError;
const validationError = ojtRecordsValidationError;

type DbContract<T> = T extends PostgresClient<infer C, infer _> ? C : never;

type Contract = DbContract<Database>;

type OjtRecordsDatabaseReason = Parameters<typeof asOjtRecordsError>[1];

type PlacementAccessor = ModelAccessor<Contract, "Placement", "public">;

const dateOf = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

const nullableDateOf = (value: string | Date | null) =>
  value === null ? null : dateOf(value);

const placementRowOf = (row: PlacementRecord) => ({
  ...row,
  officialCompletionDate: nullableDateOf(row.officialCompletionDate),
  officialStartDate: nullableDateOf(row.officialStartDate),
});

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

const placementQuery = (client: DatabaseClient) =>
  client.orm.public.Placement.select(
    "adviserId",
    "companyId",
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

const placementViewOf = (rowInput: PlacementDateRow) =>
  Result.map(
    decodeRowResult(journalPlacementRecordSchema, rowInput),
    (row) => ({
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
    })
  );

interface PlacementDateRow extends Omit<
  PlacementRecord,
  "officialCompletionDate" | "officialStartDate"
> {
  officialCompletionDate: Date | null;
  officialStartDate: Date | null;
}

const placementBlockedReason = (status: string) => {
  if (status === "active") {
    return null;
  }

  if (status === "inactive") {
    return "Your placement is paused. Journal writing resumes when your adviser resumes the placement.";
  }

  if (status === "pending_requirements" || status === "pending_deployment") {
    return "Your placement is not active yet. Journal writing opens after deployment is confirmed.";
  }

  if (status === "completed") {
    return "This placement is completed. Past journal entries stay private and are no longer editable.";
  }

  return "This placement has ended. Past journal entries stay private and are no longer editable.";
};

const entryRowOf = (rowInput: {
  accomplishments: string;
  createdAt: Date;
  journalDate: string | Date;
  slug: string;
  updatedAt: Date;
}) =>
  Result.map(
    decodeRowResult(journalEntryRowSchema, {
      ...rowInput,
      journalDate: dateOf(rowInput.journalDate),
    }),
    (row) => ({
      body: row.accomplishments,
      createdAt: row.createdAt.toISOString(),
      entryDate: utcToDateOnly(row.journalDate),
      id: row.slug,
      updatedAt: row.updatedAt.toISOString(),
    })
  );

type SaveEntryInput = Parameters<JournalRepositoryContract["saveEntry"]>[0];

const saveOwnedEntry = async (
  tx: DatabaseClient,
  studentId: bigint,
  placementId: bigint,
  entryId: string,
  input: SaveEntryInput,
  journalDate: Date,
  events: RecordedEvents
) => {
  const journalDateText = utcToDateOnly(journalDate);

  const ownedRow = await tx.orm.public.DailyJournal.select(
    "accomplishments",
    "id",
    "journalDate",
    "placementId",
    "slug"
  )
    .where({
      deletedAt: null,
      placementId,
      slug: entryId,
      studentId,
    })
    .first();

  if (ownedRow === null) {
    throw notFoundError("journal_entry");
  }

  const ownedDecoded = decodeRowResult(journalOwnedRowSchema, {
    ...ownedRow,
    journalDate: dateOf(ownedRow.journalDate),
  });

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = ownedDecoded.success;

  if (owned.journalDate.getTime() !== journalDate.getTime()) {
    const conflictRow = await tx.orm.public.DailyJournal.select("id")
      .where({ journalDate: journalDateText, placementId })
      .first();

    if (conflictRow !== null) {
      const conflictDecoded = decodeRowResult(idRowSchema, conflictRow);

      if (Result.isFailure(conflictDecoded)) {
        return Result.fail(conflictDecoded.failure);
      }

      if (conflictDecoded.success.id !== owned.id) {
        throw conflictError("journal_duplicate_date");
      }
    }
  }

  const updatedRow = await tx.orm.public.DailyJournal.where({ id: owned.id })
    .select("accomplishments", "createdAt", "journalDate", "slug", "updatedAt")
    .updateFirst({
      accomplishments: input.body,
      journalDate: journalDateText,
      status: "saved",
    });

  if (updatedRow === null) {
    throw notFoundError("journal_entry");
  }

  const updatedDecoded = decodeRowResult(journalEntryRowSchema, {
    ...updatedRow,
    journalDate: dateOf(updatedRow.journalDate),
  });

  if (Result.isFailure(updatedDecoded)) {
    return Result.fail(updatedDecoded.failure);
  }

  const updated = updatedDecoded.success;

  events.audits.push({
    action: "journal.update",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: updated.slug,
    targetType: "daily_journal",
  });

  return Result.map(entryRowOf(updated), (entry) => ({
    created: false,
    entry,
    previousBody: owned.accomplishments,
  }));
};

const saveExistingEntry = async (
  tx: DatabaseClient,
  studentId: bigint,
  placementId: bigint,
  input: SaveEntryInput,
  journalDate: Date,
  events: RecordedEvents
) => {
  const journalDateText = utcToDateOnly(journalDate);

  const existingRow = await tx.orm.public.DailyJournal.select(
    "accomplishments",
    "createdAt",
    "deletedAt",
    "id",
    "journalDate",
    "slug",
    "studentId",
    "updatedAt"
  )
    .where({ journalDate: journalDateText, placementId })
    .first();

  if (existingRow === null) {
    return null;
  }

  const existingDecoded = decodeRowResult(journalExistingRowSchema, {
    ...existingRow,
    journalDate: dateOf(existingRow.journalDate),
  });

  if (Result.isFailure(existingDecoded)) {
    return Result.fail(existingDecoded.failure);
  }

  const existing = existingDecoded.success;

  if (existing.studentId !== studentId) {
    throw conflictError("journal_duplicate_date");
  }

  const restored = existing.deletedAt !== null;

  const savedRow = await tx.orm.public.DailyJournal.where({ id: existing.id })
    .select("accomplishments", "createdAt", "journalDate", "slug", "updatedAt")
    .updateFirst({
      accomplishments: input.body,
      deletedAt: null,
      deletedById: null,
      status: "saved",
    });

  if (savedRow === null) {
    throw notFoundError("journal_entry");
  }

  const savedDecoded = decodeRowResult(journalEntryRowSchema, {
    ...savedRow,
    journalDate: dateOf(savedRow.journalDate),
  });

  if (Result.isFailure(savedDecoded)) {
    return Result.fail(savedDecoded.failure);
  }

  const saved = savedDecoded.success;

  events.audits.push({
    action: restored ? "journal.create" : "journal.update",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: saved.slug,
    targetType: "daily_journal",
  });

  return Result.map(entryRowOf(saved), (entry) => ({
    created: restored,
    entry,
    previousBody: restored ? null : existing.accomplishments,
  }));
};

const saveEntryImpl = async (
  db: Database,
  input: Parameters<JournalRepositoryContract["saveEntry"]>[0],
  events: RecordedEvents
) => {
  const tx = db;
  const studentId = requireBigInt(input.actorId, "student_record_missing");

  const placementRow = await placementQuery(tx)
    .orderBy((placement: PlacementAccessor) => placement.confirmedAt.desc())
    .where({ status: "active", studentId })
    .first();

  if (placementRow === null) {
    throw conflictError("journal_not_active");
  }

  const placementDecoded = decodeRowResult(
    journalPlacementRecordSchema,
    placementRowOf(placementRow)
  );

  if (Result.isFailure(placementDecoded)) {
    return Result.fail(placementDecoded.failure);
  }

  const placement = placementDecoded.success;

  const journalDate = dateOnlyToUtc(input.entryDate);
  const journalDateText = utcToDateOnly(journalDate);

  if (input.entryId !== null) {
    return await saveOwnedEntry(
      tx,
      studentId,
      placement.id,
      input.entryId,
      input,
      journalDate,
      events
    );
  }

  const existing = await saveExistingEntry(
    tx,
    studentId,
    placement.id,
    input,
    journalDate,
    events
  );

  if (existing !== null) {
    return existing;
  }

  const createdRow = await tx.orm.public.DailyJournal.select(
    "accomplishments",
    "createdAt",
    "journalDate",
    "slug",
    "updatedAt"
  ).create({
    accomplishments: input.body,
    journalDate: journalDateText,
    placementId: placement.id,
    slug: randomUUID(),
    status: "saved",
    studentId,
  });

  const createdDecoded = decodeRowResult(journalEntryRowSchema, {
    ...createdRow,
    journalDate: dateOf(createdRow.journalDate),
  });

  if (Result.isFailure(createdDecoded)) {
    return Result.fail(createdDecoded.failure);
  }

  const created = createdDecoded.success;

  events.audits.push({
    action: "journal.create",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: created.slug,
    targetType: "daily_journal",
  });

  return Result.map(entryRowOf(created), (entry) => ({
    created: true,
    entry,
    previousBody: null,
  }));
};

const buildPrismaJournalRepository = (db: Database) => {
  const repository: JournalRepositoryContract = {
    deleteEntry: (input) =>
      dbResultCall("delete_journal_entry", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await runOnClient(db, async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "student_record_missing"
            );

            const entryRow = await tx.orm.public.DailyJournal.select(
              "id",
              "journalDate",
              "slug"
            )
              .where({ deletedAt: null, slug: input.entryId, studentId })
              .first();

            if (entryRow === null) {
              throw notFoundError("journal_entry");
            }

            const entryDecoded = decodeRowResult(journalDeleteRowSchema, {
              ...entryRow,
              journalDate: dateOf(entryRow.journalDate),
            });

            if (Result.isFailure(entryDecoded)) {
              return Result.fail(entryDecoded.failure);
            }

            const entry = entryDecoded.success;

            await tx.orm.public.DailyJournal.where({
              id: entry.id,
            }).updateFirst({
              deletedAt: new Date(),
              deletedById: studentId,
            });

            events.audits.push({
              action: "journal.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: entry.slug,
              targetType: "daily_journal",
            });

            return Result.succeed({
              entryDate: utcToDateOnly(entry.journalDate),
              id: entry.slug,
            });
          }),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),

    readWorkspace: (input) =>
      dbResultCall<JournalWorkspaceRead>("read_journal_entries", async () => {
        const studentId = requireBigInt(
          input.actorId,
          "student_record_missing"
        );

        const placementRow = await placementQuery(db)
          .orderBy((placement: PlacementAccessor) =>
            placement.confirmedAt.desc()
          )
          .where({ studentId })
          .first();

        if (placementRow === null) {
          return Result.succeed({
            blockedReason:
              "You do not have a placement yet. Journal entries open when your placement is active.",
            entries: [],
            placement: null,
          } satisfies JournalWorkspaceRead);
        }

        const placementDecoded = decodeRowResult(
          journalPlacementRecordSchema,
          placementRowOf(placementRow)
        );

        if (Result.isFailure(placementDecoded)) {
          return Result.fail(placementDecoded.failure);
        }

        const placement = placementDecoded.success;

        const blockedReason = placementBlockedReason(placement.status);

        if (blockedReason !== null) {
          return Result.map(
            placementViewOf(placementRowOf(placementRow)),
            (view) =>
              ({
                blockedReason,
                entries: [],
                placement: view,
              }) satisfies JournalWorkspaceRead
          );
        }

        const entries = await db.orm.public.DailyJournal.select(
          "accomplishments",
          "createdAt",
          "journalDate",
          "slug",
          "updatedAt"
        )
          .orderBy([
            (entry) => entry.journalDate.desc(),
            (entry) => entry.updatedAt.desc(),
          ])
          .where({ deletedAt: null, placementId: placement.id, studentId })
          .all();

        return Result.map(
          Result.all({
            blockedReason: Result.succeed(null),
            entries: Result.all(entries.map(entryRowOf)),
            placement: placementViewOf(placementRowOf(placementRow)),
          }),
          (value) => value satisfies JournalWorkspaceRead
        );
      }),

    saveEntry: (input) =>
      dbResultCall("save_journal_entry", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await saveEntryImpl(db, input, events),
          (outcome) => ({
            ...outcome,
            auditEvents: events.audits,
          })
        );
      }),
  };

  return repository;
};

export const createPrismaJournalRepository = () =>
  repositoryOnActiveDatabase(buildPrismaJournalRepository);
