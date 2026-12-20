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
  JournalDeleteResult,
  JournalRepositoryContract,
  JournalSaveResult,
  JournalWorkspaceRead,
} from "@core/modules/ojt-records/application/ports/journal-repository";
import {
  dateOnlyToUtc,
  utcToDateOnly,
} from "@core/modules/ojt-records/domain/time-calendar";
import { toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import { repositoryOnActiveDatabase } from "@core/shared/transaction";
import type { DatabaseClient } from "@core/shared/transaction";
import { Effect } from "effect";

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

const placementViewOf = (rowInput: PlacementRecord) => {
  const row = decodeRow(journalPlacementRecordSchema, rowInput);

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
}) => {
  const row = decodeRow(journalEntryRowSchema, rowInput);

  return {
    body: row.accomplishments,
    createdAt: row.createdAt.toISOString(),
    entryDate: utcToDateOnly(row.journalDate),
    id: row.slug,
    updatedAt: row.updatedAt.toISOString(),
  };
};

type SaveEntryInput = Parameters<JournalRepositoryContract["saveEntry"]>[0];

const saveOwnedEntry = async (
  tx: DatabaseClient,
  studentId: bigint,
  placementId: bigint,
  entryId: string,
  input: SaveEntryInput,
  journalDate: Date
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

  const owned = decodeRow(journalOwnedRowSchema, ownedRow);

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

    const conflict =
      conflictRow === null ? null : decodeRow(idRowSchema, conflictRow);

    if (conflict !== null && conflict.id !== owned.id) {
      throw conflictError("journal_duplicate_date");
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

  const updated = decodeRow(journalEntryRowSchema, updatedRow);

  await appendAuditRow(tx, {
    action: "journal.update",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: updated.slug,
    targetType: "daily_journal",
  });

  return {
    created: false,
    entry: entryRowOf(updated),
    previousBody: owned.accomplishments,
  } satisfies JournalSaveResult;
};

const saveExistingEntry = async (
  tx: DatabaseClient,
  studentId: bigint,
  placementId: bigint,
  input: SaveEntryInput,
  journalDate: Date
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

  const existing = decodeRow(journalExistingRowSchema, existingRow);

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

  const saved = decodeRow(journalEntryRowSchema, savedRow);

  await appendAuditRow(tx, {
    action: restored ? "journal.create" : "journal.update",
    actorId: input.actorId,
    actorRole: "student",
    outcome: "done",
    targetId: saved.slug,
    targetType: "daily_journal",
  });

  return {
    created: restored,
    entry: entryRowOf(saved),
    previousBody: restored ? null : existing.accomplishments,
  } satisfies JournalSaveResult;
};

const buildPrismaJournalRepository = (db: Database) => {
  const repository: JournalRepositoryContract = {
    deleteEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "delete_journal_entry"),
        try: async () =>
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

            const entry = decodeRow(journalDeleteRowSchema, entryRow);

            await tx.dailyJournal.update({
              data: { deletedAt: new Date(), deletedById: studentId },
              where: { id: entry.id },
            });
            await appendAuditRow(tx, {
              action: "journal.delete",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: entry.slug,
              targetType: "daily_journal",
            });

            return {
              entryDate: utcToDateOnly(entry.journalDate),
              id: entry.slug,
            } satisfies JournalDeleteResult;
          }),
      }),

    readWorkspace: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "read_journal_entries"),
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

          if (placementRow === null) {
            return {
              blockedReason:
                "You do not have a placement yet. Journal entries open when your placement is active.",
              entries: [],
              placement: null,
            } satisfies JournalWorkspaceRead;
          }

          const placement = decodeRow(
            journalPlacementRecordSchema,
            placementRow
          );

          const blockedReason = placementBlockedReason(placement.status);

          if (blockedReason !== null) {
            return {
              blockedReason,
              entries: [],
              placement: placementViewOf(placement),
            } satisfies JournalWorkspaceRead;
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

          return {
            blockedReason: null,
            entries: entries.map(entryRowOf),
            placement: placementViewOf(placement),
          } satisfies JournalWorkspaceRead;
        },
      }),

    saveEntry: (input) =>
      Effect.tryPromise({
        catch: (cause) => asOjtRecordsError(cause, "save_journal_entry"),
        try: async () =>
          await runOnClient(db, async (tx) => {
            const studentId = requireBigInt(
              input.actorId,
              "student_record_missing"
            );

            const placementRow = await tx.placement.findFirst({
              orderBy: { confirmedAt: "desc" },
              select: placementSelect,
              where: { status: "active", studentId },
            });

            if (placementRow === null) {
              throw conflictError("journal_not_active");
            }

            const placement = decodeRow(
              journalPlacementRecordSchema,
              placementRow
            );

            const journalDate = dateOnlyToUtc(input.entryDate);

            if (input.entryId !== null) {
              return await saveOwnedEntry(
                tx,
                studentId,
                placement.id,
                input.entryId,
                input,
                journalDate
              );
            }

            const existing = await saveExistingEntry(
              tx,
              studentId,
              placement.id,
              input,
              journalDate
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

            const created = decodeRow(journalEntryRowSchema, createdRow);

            await appendAuditRow(tx, {
              action: "journal.create",
              actorId: input.actorId,
              actorRole: "student",
              outcome: "done",
              targetId: created.slug,
              targetType: "daily_journal",
            });

            return {
              created: true,
              entry: entryRowOf(created),
              previousBody: null,
            } satisfies JournalSaveResult;
          }),
      }),
  };

  return repository;
};

export const createPrismaJournalRepository = () =>
  repositoryOnActiveDatabase(buildPrismaJournalRepository);
