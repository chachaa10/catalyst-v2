import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import type { AuditRepositoryShape } from "../application/ports/audit-repository";
import type {
  AuditFilter,
  AuditInput,
  AuditOutcome,
  AuditRow,
} from "../domain/audit";
import { trimReason } from "../domain/audit";

/**
 * The audit row shape lives here. A business module writes the row inside its
 * own transaction, so the append takes the transaction client.
 */
export type AuditClient = Pick<Database, "auditEvent">;

interface AuditRowSource {
  action: string;
  actorId: string | null;
  actorRole: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  id: string;
  metadata: unknown;
  outcome: string;
  reason: string | null;
  requestId: string | null;
  targetId: string | null;
  targetType: string;
}

const OUTCOME_ALIASES: Record<string, AuditOutcome> = {
  denied: "denied",
  done: "done",
  failed: "failed",
  success: "done",
};

const toOutcome = (outcome: string): AuditOutcome =>
  OUTCOME_ALIASES[outcome] ?? "done";

const toMetadata = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;

export const toAuditRow = (
  row: AuditRowSource,
  actorName: string | null = null
): AuditRow => ({
  action: row.action,
  actorId: row.actorId,
  actorName,
  actorRole: row.actorRole,
  archivedAt: row.archivedAt,
  createdAt: row.createdAt,
  id: row.id,
  metadata: toMetadata(row.metadata),
  outcome: toOutcome(row.outcome),
  reason: row.reason,
  requestId: row.requestId,
  targetId: row.targetId,
  targetType: row.targetType,
});

/**
 * Append one audit row. Call this inside the caller transaction.
 * The row holds no name, no email, and no file content.
 */
export const appendAuditRow = async (
  client: AuditClient,
  input: AuditInput
): Promise<void> => {
  await client.auditEvent.create({
    data: {
      action: input.action,
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: (input.metadata ?? undefined) as never,
      outcome: input.outcome,
      reason: trimReason(input.reason),
      requestId: input.requestId ?? null,
      targetId: input.targetId ?? null,
      targetType: input.targetType,
    },
  });
};

const actorNameFor = async (
  db: Pick<Database, "user">,
  actorId: string | null
): Promise<string | null> => {
  if (!actorId) {
    return null;
  }
  const actor = await db.user.findUnique({
    select: { name: true },
    where: { id: actorId },
  });
  return actor?.name ?? null;
};

const actorNamesFor = async (
  db: Pick<Database, "user">,
  actorIds: (string | null)[]
): Promise<Map<string, string>> => {
  const ids = [...new Set(actorIds.filter((id): id is string => id !== null))];
  if (ids.length === 0) {
    return new Map();
  }
  const actors = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: ids } },
  });
  return new Map(actors.map((actor) => [actor.id, actor.name]));
};

const whereFor = (filter: AuditFilter) => {
  const where: Record<string, unknown> = {};
  if (filter.action) {
    where.action = filter.action;
  }
  if (filter.actorId) {
    where.actorId = filter.actorId;
  }
  if (filter.outcome) {
    where.outcome = filter.outcome;
  }
  if (filter.targetType) {
    where.targetType = filter.targetType;
  }
  if (filter.targetId) {
    where.targetId = filter.targetId;
  }
  if (filter.from || filter.to) {
    where.createdAt = {
      ...(filter.from ? { gte: new Date(filter.from) } : {}),
      ...(filter.to ? { lte: new Date(filter.to) } : {}),
    };
  }
  return where;
};

export const createPrismaAuditRepository = (
  db: Database
): AuditRepositoryShape => ({
  append: (input) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not write the audit row."),
      try: async () => {
        const row = await db.auditEvent.create({
          data: {
            action: input.action,
            actorId: input.actorId,
            actorRole: input.actorRole,
            metadata: (input.metadata ?? undefined) as never,
            outcome: input.outcome,
            reason: trimReason(input.reason),
            requestId: input.requestId ?? null,
            targetId: input.targetId ?? null,
            targetType: input.targetType,
          },
        });
        return toAuditRow(row, await actorNameFor(db, row.actorId));
      },
    }),

  archiveBefore: (cutoff) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not archive the audit rows."),
      try: async () => {
        const result = await db.auditEvent.updateMany({
          data: { archivedAt: new Date() },
          where: { archivedAt: null, createdAt: { lt: cutoff } },
        });
        return result.count;
      },
    }),

  forTarget: (input) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the audit trail."),
      try: () =>
        db.auditEvent.findMany({
          orderBy: { createdAt: "desc" },
          take: 200,
          where: { targetId: input.targetId, targetType: input.targetType },
        }),
    }).pipe(
      Effect.flatMap((rows) =>
        Effect.promise(async () => {
          const names = await actorNamesFor(
            db,
            rows.map((row) => row.actorId)
          );
          return rows.map((row) =>
            toAuditRow(row, names.get(row.actorId ?? "") ?? null)
          );
        })
      )
    ),

  list: (filter) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the audit trail."),
      try: async () => {
        const where = whereFor(filter);
        const [rows, total] = await Promise.all([
          db.auditEvent.findMany({
            orderBy: { createdAt: "desc" },
            skip: (filter.page - 1) * filter.limit,
            take: filter.limit,
            where,
          }),
          db.auditEvent.count({ where }),
        ]);
        const names = await actorNamesFor(
          db,
          rows.map((row) => row.actorId)
        );
        return {
          rows: rows.map((row) =>
            toAuditRow(row, names.get(row.actorId ?? "") ?? null)
          ),
          total,
        };
      },
    }),
});
