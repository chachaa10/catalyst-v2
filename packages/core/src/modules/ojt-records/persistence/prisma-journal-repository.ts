import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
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
import type { DatabaseClient } from "@core/shared/transaction";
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
  journalDate: Date;
  slug: string;
  updatedAt: Date;
}) =>
  Result.map(decodeRowResult(journalEntryRowSchema, rowInput), (row) => ({
    body: row.accomplishments,
    createdAt: row.createdAt.toISOString(),
    entryDate: utcToDateOnly(row.journalDate),
    id: row.slug,
    updatedAt: row.updatedAt.toISOString(),
  }));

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
  const ownedRow = await tx.dailyJournal.findFirst({
    select: {
      accomplishments: true,
      id: true,
      journalDate: true,
      placementId: true,
      slug: true,
    },
    where: {
      deletedAt: null,
      placementId,
      slug: entryId,
      studentId,
    },
  });

  if (ownedRow === null) {
    throw notFoundError("journal_entry");
  }

  const ownedDecoded = decodeRowResult(journalOwnedRowSchema, ownedRow);

  if (Result.isFailure(ownedDecoded)) {
    return Result.fail(ownedDecoded.failure);
  }

  const owned = ownedDecoded.success;

  if (owned.journalDate.getTime() !== journalDate.getTime()) {
    const conflictRow = await tx.dailyJournal.findUnique({
      select: { id: true },
      where: {
        placementId_journalDate: {
          journalDate,
          placementId,
        },
      },
    });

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

  const updatedRow = await tx.dailyJournal.update({
    data: {
      accomplishments: input.body,
      journalDate,
      status: "saved",
    },
    select: {
      accomplishments: true,
      createdAt: true,
      journalDate: true,
      slug: true,
      updatedAt: true,
    },
    where: { id: owned.id },
  });

  const updatedDecoded = decodeRowResult(journalEntryRowSchema, updatedRow);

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
  const existingRow = await tx.dailyJournal.findUnique({
    select: {
      accomplishments: true,
      createdAt: true,
      deletedAt: true,
      id: true,
      journalDate: true,
      slug: true,
      studentId: true,
      updatedAt: true,
    },
    where: {
      placementId_journalDate: {
        journalDate,
        placementId,
      },
    },
  });

  if (existingRow === null) {
    return null;
  }

  const existingDecoded = decodeRowResult(
    journalExistingRowSchema,
    existingRow
  );

  if (Result.isFailure(existingDecoded)) {
    return Result.fail(existingDecoded.failure);
  }

  const existing = existingDecoded.success;

  if (existing.studentId !== studentId) {
    throw conflictError("journal_duplicate_date");
  }

  const restored = existing.deletedAt !== null;

  const savedRow = await tx.dailyJournal.update({
    data: {
      accomplishments: input.body,
      deletedAt: null,
      deletedById: null,
      status: "saved",
    },
    select: {
      accomplishments: true,
      createdAt: true,
      journalDate: true,
      slug: true,
      updatedAt: true,
    },
    where: { id: existing.id },
  });

  const savedDecoded = decodeRowResult(journalEntryRowSchema, savedRow);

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

  const placementRow = await tx.placement.findFirst({
    orderBy: { confirmedAt: "desc" },
    select: placementSelect,
    where: { status: "active", studentId },
  });

  if (placementRow === null) {
    throw conflictError("journal_not_active");
  }

  const placementDecoded = decodeRowResult(
    journalPlacementRecordSchema,
    placementRow
  );

  if (Result.isFailure(placementDecoded)) {
    return Result.fail(placementDecoded.failure);
  }

  const placement = placementDecoded.success;

  const journalDate = dateOnlyToUtc(input.entryDate);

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

  const createdRow = await tx.dailyJournal.create({
    data: {
      accomplishments: input.body,
      journalDate,
      placementId: placement.id,
      slug: randomUUID(),
      status: "saved",
      studentId,
    },
    select: {
      accomplishments: true,
      createdAt: true,
      journalDate: true,
      slug: true,
      updatedAt: true,
    },
  });

  const createdDecoded = decodeRowResult(journalEntryRowSchema, createdRow);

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

            const entryRow = await tx.dailyJournal.findFirst({
              select: { id: true, journalDate: true, slug: true },
              where: { deletedAt: null, slug: input.entryId, studentId },
            });

            if (entryRow === null) {
              throw notFoundError("journal_entry");
            }

            const entryDecoded = decodeRowResult(
              journalDeleteRowSchema,
              entryRow
            );

            if (Result.isFailure(entryDecoded)) {
              return Result.fail(entryDecoded.failure);
            }

            const entry = entryDecoded.success;

            await tx.dailyJournal.update({
              data: { deletedAt: new Date(), deletedById: studentId },
              where: { id: entry.id },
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

        const placementRow = await db.placement.findFirst({
          orderBy: { confirmedAt: "desc" },
          select: placementSelect,
          where: { studentId },
        });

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
          placementRow
        );

        if (Result.isFailure(placementDecoded)) {
          return Result.fail(placementDecoded.failure);
        }

        const placement = placementDecoded.success;

        const blockedReason = placementBlockedReason(placement.status);

        if (blockedReason !== null) {
          return Result.map(
            placementViewOf(placementRow),
            (view) =>
              ({
                blockedReason,
                entries: [],
                placement: view,
              }) satisfies JournalWorkspaceRead
          );
        }

        const entries = await db.dailyJournal.findMany({
          orderBy: [{ journalDate: "desc" }, { updatedAt: "desc" }],
          select: {
            accomplishments: true,
            createdAt: true,
            journalDate: true,
            slug: true,
            updatedAt: true,
          },
          where: { deletedAt: null, placementId: placement.id, studentId },
        });

        return Result.map(
          Result.all({
            blockedReason: Result.succeed(null),
            entries: Result.all(entries.map(entryRowOf)),
            placement: placementViewOf(placementRow),
          }),
          (value) => value satisfies JournalWorkspaceRead
        );
      }),

    saveEntry: (input) =>
      dbResultCall("save_journal_entry", async () => {
        const events = createRecordedEvents();

        return Result.map(
          await saveEntryImpl(db, input, events),
          (outcome) => ({ ...outcome, auditEvents: events.audits })
        );
      }),
  };

  return repository;
};

export const createPrismaJournalRepository = () =>
  repositoryOnActiveDatabase(buildPrismaJournalRepository);
