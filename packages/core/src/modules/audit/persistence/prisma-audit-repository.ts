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
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { TransactionService } from "@core/shared/transaction";
import { Effect, Predicate, Schema } from "effect";

export type AuditClient = Pick<Database, "auditLog">;

interface AuditRowSource {
  action: string;
  actorId: bigint | null;
  actorRole: string | null;
  createdAt: Date;
  entityId: bigint | null;
  entitySlug: string | null;
  entityType: string;
  id: bigint;
  newValues: Prisma.JsonValue;
  reason: string | null;
  requestId: string | null;
}

const OUTCOME_ALIASES = {
  denied: "denied",
  done: "done",
  failed: "failed",
  success: "done",
} satisfies Record<string, AuditOutcome>;

const toOutcome: (outcome: string) => AuditOutcome = (outcome) => {
  if (outcome === "denied") {
    return OUTCOME_ALIASES.denied;
  }

  if (outcome === "failed") {
    return OUTCOME_ALIASES.failed;
  }

  if (outcome === "success") {
    return OUTCOME_ALIASES.success;
  }

  return OUTCOME_ALIASES.done;
};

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

const isText = (value: Prisma.JsonValue | undefined) =>
  Schema.is(Schema.String)(value);

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const storedMetadata = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value) || Array.isArray(value)) {
    return null;
  }

  const rest = Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== "outcome")
  );

  return Schema.is(AuditMetadataSchema)(rest) ? rest : null;
};

const storedOutcome = (value: Prisma.JsonValue) => {
  if (!Predicate.isObject(value) || Array.isArray(value)) {
    return "done";
  }

  const { outcome } = value;

  return isText(outcome) ? toOutcome(outcome) : "done";
};

export const toAuditRow = (
  row: AuditRowSource,
  actorName: string | null = null
) =>
  ({
    action: row.action,
    actorId: row.actorId === null ? null : String(row.actorId),
    actorName,
    actorRole: row.actorRole,
    archivedAt: null,
    createdAt: row.createdAt,
    id: String(row.id),
    metadata: storedMetadata(row.newValues),
    outcome: storedOutcome(row.newValues),
    reason: row.reason,
    requestId: row.requestId,
    targetId:
      row.entitySlug ?? (row.entityId === null ? null : String(row.entityId)),
    targetType: row.entityType,
  }) satisfies AuditRow;

const auditDataFor = (input: AuditInput) => {
  const metadata = Schema.is(AuditMetadataSchema)(input.metadata)
    ? input.metadata
    : null;

  const targetId = input.targetId ?? null;

  const numericTarget =
    targetId !== null && isNumericId(targetId) ? toBigIntId(targetId) : null;

  return {
    action: input.action,
    actorId: toBigIntId(input.actorId),
    actorRole: input.actorRole,
    entityId: numericTarget,
    entitySlug: numericTarget === null ? targetId : null,
    entityType: input.targetType,
    newValues: { ...metadata, outcome: input.outcome },
    reason: trimReason(input.reason),
    requestId: parseRequestId(input.requestId),
  };
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const parseRequestId = (value: string | null | undefined) => {
  if (!hasText(value) || !uuidPattern.test(value)) {
    return null;
  }

  return value;
};

export const appendAuditRow = async (
  client: AuditClient,
  input: AuditInput
) => {
  await client.auditLog.create({ data: auditDataFor(input) });
};

const actorNameFor = async (
  db: Pick<Database, "user">,
  actorId: bigint | null
) => {
  if (actorId === null) {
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
  actorIds: (bigint | null)[]
) => {
  const names = new Map<string, string>();
  const ids = [...new Set(actorIds.filter((id) => id !== null))];

  if (ids.length === 0) {
    return names;
  }

  const actors = await db.user.findMany({
    select: { id: true, name: true },
    where: { id: { in: ids } },
  });

  for (const actor of actors) {
    if (isText(actor.name)) {
      names.set(String(actor.id), actor.name);
    }
  }

  return names;
};

const whereFor = (filter: AuditFilter) => {
  const where: Prisma.AuditLogWhereInput = {};

  if (hasText(filter.action)) {
    where.action = filter.action;
  }

  if (hasText(filter.actorId)) {
    where.actorId = toBigIntId(filter.actorId) ?? -1n;
  }

  if (hasText(filter.targetType)) {
    where.entityType = filter.targetType;
  }

  if (hasText(filter.targetId)) {
    if (isNumericId(filter.targetId)) {
      where.entityId = toBigIntId(filter.targetId);
    } else {
      where.entitySlug = filter.targetId;
    }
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

type AuditLogRow = Awaited<
  ReturnType<Database["auditLog"]["findMany"]>
>[number];

const nameFor = (row: AuditLogRow, names: Map<string, string>) =>
  row.actorId === null ? null : (names.get(String(row.actorId)) ?? null);

const matchesOutcome = (row: AuditRow, outcome: string | null) =>
  outcome === null || row.outcome === outcome;

const listAuditRows = async (
  db: Database,
  filter: AuditFilter & { limit: number; page: number }
) => {
  const where = whereFor(filter);
  const outcomeFilter = hasText(filter.outcome) ? filter.outcome : null;

  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (filter.page - 1) * filter.limit,
      take: filter.limit * 5,
      where,
    }),
    db.auditLog.count({ where }),
  ]);

  const names = await actorNamesFor(
    db,
    rows.map((row) => row.actorId)
  );

  const filtered = rows
    .map((row) => toAuditRow(row, nameFor(row, names)))
    .filter((row) => matchesOutcome(row, outcomeFilter));

  return {
    rows: filtered.slice(0, filter.limit),
    total: outcomeFilter === null ? total : filtered.length,
  };
};

export const createPrismaAuditRepository = (db: Database) =>
  ({
    append: (input) =>
      Effect.gen(function* appendAudit() {
        const { db: activeDb } = yield* TransactionService;

        return yield* Effect.tryPromise({
          catch: () => databaseError("Could not write the audit row."),
          try: async () => {
            const row = await activeDb.auditLog.create({
              data: auditDataFor(input),
            });

            return toAuditRow(row, await actorNameFor(activeDb, row.actorId));
          },
        });
      }),

    archiveBefore: (cutoff) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not archive the audit rows."),
        try: async () => {
          const result = await db.auditLog.deleteMany({
            where: { createdAt: { lt: cutoff } },
          });

          return result.count;
        },
      }),

    forTarget: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the audit trail."),
        try: async () => {
          const numeric = isNumericId(input.targetId)
            ? toBigIntId(input.targetId)
            : null;

          return await db.auditLog.findMany({
            orderBy: { createdAt: "desc" },
            take: 200,
            where: {
              entityType: input.targetType,
              ...(numeric === null
                ? { entitySlug: input.targetId }
                : { entityId: numeric }),
            },
          });
        },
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
                row.actorId === null
                  ? null
                  : (names.get(String(row.actorId)) ?? null)
              )
            );
          })
        )
      ),

    list: (filter) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the audit trail."),
        try: async () => await listAuditRows(db, filter),
      }),
  }) satisfies AuditRepositoryContract;
