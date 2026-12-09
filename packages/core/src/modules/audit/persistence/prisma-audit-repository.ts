import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { AuditRepositoryContract } from "@core/modules/audit/application/ports/audit-repository";
import type {
  AuditFilter,
  AuditMetadata,
  AuditMetadataValue,
  AuditInput,
  AuditOutcome,
  AuditRow,
} from "@core/modules/audit/domain/audit";
import { trimReason } from "@core/modules/audit/domain/audit";
import { databaseError } from "@core/shared/errors";
import { DateTime, Effect, Predicate, Schema } from "effect";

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

const OUTCOME_ALIASES = {
  denied: "denied",
  done: "done",
  failed: "failed",
  success: "done",
} satisfies Record<string, AuditOutcome>;

const isOutcomeAlias = (value: string): value is keyof typeof OUTCOME_ALIASES =>
  value in OUTCOME_ALIASES;

const toOutcome = (outcome: string) =>
  (isOutcomeAlias(outcome)
    ? OUTCOME_ALIASES[outcome]
    : "done") satisfies AuditOutcome;

const isAuditMetadataValue = (value: unknown): value is AuditMetadataValue => {
  if (
    value === null ||
    value === undefined ||
    Schema.is(Schema.String)(value) ||
    Schema.is(Schema.Finite)(value) ||
    Schema.is(Schema.Boolean)(value)
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isAuditMetadataValue);
  }

  return (
    Predicate.isObject(value) &&
    Object.values(value).every(isAuditMetadataValue)
  );
};

const isAuditMetadata = (value: unknown): value is AuditMetadata =>
  Predicate.isObject(value) &&
  !Array.isArray(value) &&
  Object.values(value).every(isAuditMetadataValue);

const AuditMetadataSchema = Schema.declare<AuditMetadata>(isAuditMetadata);

const jsonMetadata = (metadata: AuditMetadata | null | undefined) =>
  metadata ?? undefined;

const isText = (value: unknown): value is string =>
  Schema.is(Schema.String)(value);

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

export const toAuditRow = (
  row: AuditRowSource,
  actorName: string | null = null
) =>
  ({
    action: row.action,
    actorId: row.actorId,
    actorName,
    actorRole: row.actorRole,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    id: row.id,
    metadata: Schema.is(AuditMetadataSchema)(row.metadata)
      ? row.metadata
      : null,
    outcome: toOutcome(row.outcome),
    reason: row.reason,
    requestId: row.requestId,
    targetId: row.targetId,
    targetType: row.targetType,
  }) satisfies AuditRow;

export const appendAuditRow = async (
  client: AuditClient,
  input: AuditInput
) => {
  const metadata = jsonMetadata(
    Schema.is(AuditMetadataSchema)(input.metadata) ? input.metadata : undefined
  );

  const data: Prisma.AuditEventUncheckedCreateInput = {
    action: input.action,
    actorId: input.actorId,
    actorRole: input.actorRole,
    outcome: input.outcome,
    reason: trimReason(input.reason),
    requestId: input.requestId ?? null,
    targetId: input.targetId ?? null,
    targetType: input.targetType,
  };

  if (metadata !== undefined) {
    data.metadata = metadata;
  }

  await client.auditEvent.create({ data });
};

const actorNameFor = async (
  db: Pick<Database, "user">,
  actorId: string | null
) => {
  if (actorId === null || actorId.length === 0) {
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
) => {
  const names = new Map<string, string>();
  const ids = [...new Set(actorIds.filter((id): id is string => id !== null))];

  if (ids.length === 0) {
    return names;
  }

  const actors = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: ids } },
  });

  for (const actor of actors) {
    if (isText(actor.id) && isText(actor.name)) {
      names.set(actor.id, actor.name);
    }
  }

  return names;
};

const whereFor = (filter: AuditFilter) => {
  const where: Prisma.AuditEventWhereInput = {};

  if (hasText(filter.action)) {
    where.action = filter.action;
  }

  if (hasText(filter.actorId)) {
    where.actorId = filter.actorId;
  }

  if (hasText(filter.outcome)) {
    where.outcome = filter.outcome;
  }

  if (hasText(filter.targetType)) {
    where.targetType = filter.targetType;
  }

  if (hasText(filter.targetId)) {
    where.targetId = filter.targetId;
  }

  if (hasText(filter.from) || hasText(filter.to)) {
    const createdAt: Prisma.DateTimeFilter = {};

    if (hasText(filter.from)) {
      createdAt.gte = new Date(filter.from);
    }

    if (hasText(filter.to)) {
      createdAt.lte = new Date(filter.to);
    }

    where.createdAt = createdAt;
  }

  return where;
};

export const createPrismaAuditRepository = (db: Database) =>
  ({
    append: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not write the audit row."),
        try: async () => {
          const metadata = jsonMetadata(
            Schema.is(AuditMetadataSchema)(input.metadata)
              ? input.metadata
              : undefined
          );

          const data: Prisma.AuditEventUncheckedCreateInput = {
            action: input.action,
            actorId: input.actorId,
            actorRole: input.actorRole,
            outcome: input.outcome,
            reason: trimReason(input.reason),
            requestId: input.requestId ?? null,
            targetId: input.targetId ?? null,
            targetType: input.targetType,
          };

          if (metadata !== undefined) {
            data.metadata = metadata;
          }

          const row = await db.auditEvent.create({ data });

          return toAuditRow(row, await actorNameFor(db, row.actorId));
        },
      }),

    archiveBefore: (cutoff) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not archive the audit rows."),
        try: async () => {
          const result = await db.auditEvent.updateMany({
            data: { archivedAt: DateTime.toDateUtc(DateTime.nowUnsafe()) },
            where: { archivedAt: null, createdAt: { lt: cutoff } },
          });

          return result.count;
        },
      }),

    forTarget: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the audit trail."),
        try: async () =>
          await db.auditEvent.findMany({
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
              toAuditRow(
                row,
                names.get(isText(row.actorId) ? row.actorId : "") ?? null
              )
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
              toAuditRow(
                row,
                names.get(isText(row.actorId) ? row.actorId : "") ?? null
              )
            ),
            total,
          };
        },
      }),
  }) satisfies AuditRepositoryContract;
