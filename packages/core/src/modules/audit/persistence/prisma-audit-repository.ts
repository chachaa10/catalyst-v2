import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { auditDatabaseError } from "@core/modules/audit/application/audit-errors";
import type { AuditRepositoryContract } from "@core/modules/audit/application/ports/audit-repository";
import type { AdminAuditVisibility } from "@core/modules/audit/domain/admin-audit";
import type {
  AuditFilter,
  AuditInput,
  AuditPage,
  AuditRow,
} from "@core/modules/audit/domain/audit";
import { trimReason } from "@core/modules/audit/domain/audit";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Result, Schema } from "effect";

import { toAuditRow } from "./audit-row-mappers";
import type { AuditRowSource } from "./audit-row-mappers";
import { auditLogRowSchema, auditMetadataSchema } from "./audit-row-schemas";

type AuditClient = Pick<Database, "auditLog">;

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const auditDataFor = (input: AuditInput) => {
  const metadata = Schema.is(auditMetadataSchema)(input.metadata)
    ? input.metadata
    : null;

  const targetId = input.targetId ?? null;

  const numericTarget =
    targetId !== null && isNumericId(targetId) ? toBigIntId(targetId) : null;

  const previousValues = Schema.is(auditMetadataSchema)(input.previousValues)
    ? input.previousValues
    : undefined;

  const data = {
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

  if (previousValues !== undefined) {
    return { ...data, previousValues };
  }

  return data;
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
    if (hasText(actor.name)) {
      names.set(String(actor.id), actor.name);
    }
  }

  return names;
};

const inclusiveEnd = (value: string) => {
  const end = new Date(value);

  if (value.length === 10) {
    end.setUTCHours(23, 59, 59, 999);
  }

  return end;
};

const deniedOutcomeWhere = () => ({
  newValues: { equals: "denied", path: ["outcome"] },
});

const adminVisibilityWhere = (visibility: AdminAuditVisibility) => {
  const hiddenActions = visibility.hiddenActionPrefixes.map((prefix) => ({
    action: { startsWith: prefix },
  }));

  return {
    AND: [
      {
        OR: [
          { entityType: { in: [...visibility.targetTypes] } },
          deniedOutcomeWhere(),
        ],
      },
      {
        OR: [{ NOT: { OR: hiddenActions } }, deniedOutcomeWhere()],
      },
    ],
  };
};

const whereFor = (
  filter: AuditFilter & { adminVisibility?: AdminAuditVisibility }
) => {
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
      createdAt.lte = inclusiveEnd(filter.to);
    }

    where.createdAt = createdAt;
  }

  if (filter.adminVisibility) {
    where.AND = [adminVisibilityWhere(filter.adminVisibility)];
  }

  return where;
};

const nameFor = (
  row: { readonly actorId: bigint | null },
  names: Map<string, string>
) => (row.actorId === null ? null : (names.get(String(row.actorId)) ?? null));

const matchesOutcome = (row: AuditRow, outcome: string | null) =>
  outcome === null || row.outcome === outcome;

type AuditLogRowInput = Awaited<
  ReturnType<Database["auditLog"]["findMany"]>
>[number];

const decodeRow = (
  row: AuditLogRowInput,
  reason: "append_audit_row" | "read_audit_target" | "read_audit_trail"
) => {
  const decoded = Schema.decodeUnknownResult(auditLogRowSchema)(row);

  return Result.isFailure(decoded)
    ? Effect.fail(auditDatabaseError(reason, decoded.failure))
    : Effect.succeed(decoded.success);
};

const decodeRows = (
  rows: readonly AuditLogRowInput[],
  reason: "read_audit_target" | "read_audit_trail"
) =>
  Effect.gen(function* decodeAuditRows() {
    const decoded: AuditRowSource[] = [];

    for (const row of rows) {
      const value = yield* decodeRow(row, reason);
      const { newValues } = value;

      decoded.push({
        action: value.action,
        actorId: value.actorId,
        actorRole: value.actorRole,
        createdAt: value.createdAt,
        entityId: value.entityId,
        entitySlug: value.entitySlug,
        entityType: value.entityType,
        id: value.id,
        newValues,
        reason: value.reason,
        requestId: value.requestId,
      });
    }

    return decoded;
  });

const listAuditRows = (
  db: DatabaseClient,
  filter: AuditFilter & {
    adminVisibility?: AdminAuditVisibility;
    limit: number;
    page: number;
    allRows?: boolean;
  }
) =>
  Effect.gen(function* listAuditRowsEffect() {
    const where = whereFor(filter);
    const outcomeFilter = hasText(filter.outcome) ? filter.outcome : null;

    const offset = (filter.page - 1) * filter.limit;
    const paginate = outcomeFilter === null && filter.allRows !== true;

    const query: Prisma.AuditLogFindManyArgs = {
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    };

    if (paginate) {
      query.skip = offset;
      query.take = filter.limit;
    }

    const [rows, total] = yield* Effect.tryPromise({
      catch: (cause) => auditDatabaseError("read_audit_trail", cause),
      try: async () =>
        await Promise.all([
          db.auditLog.findMany(query),
          db.auditLog.count({ where }),
        ]),
    });

    const names = yield* Effect.tryPromise({
      catch: (cause) => auditDatabaseError("read_audit_trail", cause),
      try: async () =>
        await actorNamesFor(
          db,
          rows.map((row) => row.actorId)
        ),
    });

    const decoded = yield* decodeRows(rows, "read_audit_trail");

    const mapped = decoded.map((row) => toAuditRow(row, nameFor(row, names)));

    const filtered = mapped.filter((row) => matchesOutcome(row, outcomeFilter));

    return {
      rows:
        paginate || filter.allRows === true
          ? filtered
          : filtered.slice(offset, offset + filter.limit),
      total: outcomeFilter === null ? total : filtered.length,
    } satisfies AuditPage;
  });

export const createPrismaAuditRepository = () =>
  ({
    append: (input) =>
      withActiveDatabase((db) =>
        Effect.gen(function* appendAudit() {
          const { created, actorName } = yield* Effect.tryPromise({
            catch: (cause) => auditDatabaseError("append_audit_row", cause),
            try: async () => {
              const createdRow = await db.auditLog.create({
                data: auditDataFor(input),
              });

              return {
                actorName: await actorNameFor(db, createdRow.actorId),
                created: createdRow,
              };
            },
          });

          const decoded = yield* decodeRow(created, "append_audit_row");

          return toAuditRow(
            {
              action: decoded.action,
              actorId: decoded.actorId,
              actorRole: decoded.actorRole,
              createdAt: decoded.createdAt,
              entityId: decoded.entityId,
              entitySlug: decoded.entitySlug,
              entityType: decoded.entityType,
              id: decoded.id,
              newValues: decoded.newValues,
              reason: decoded.reason,
              requestId: decoded.requestId,
            },
            actorName
          );
        })
      ),

    archiveBefore: (cutoff) =>
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: (cause) => auditDatabaseError("archive_audit_rows", cause),
          try: async () => {
            const result = await db.auditLog.deleteMany({
              where: { createdAt: { lt: cutoff } },
            });

            return result.count;
          },
        })
      ),

    forTarget: (input) =>
      withActiveDatabase((db) =>
        Effect.gen(function* auditForTarget() {
          const numeric = isNumericId(input.targetId)
            ? toBigIntId(input.targetId)
            : null;

          const rows = yield* Effect.tryPromise({
            catch: (cause) => auditDatabaseError("read_audit_target", cause),
            try: async () =>
              await db.auditLog.findMany({
                orderBy: { createdAt: "desc" },
                take: 200,
                where: {
                  entityType: input.targetType,
                  ...(numeric === null
                    ? { entitySlug: input.targetId }
                    : { entityId: numeric }),
                },
              }),
          });

          const names = yield* Effect.tryPromise({
            catch: (cause) => auditDatabaseError("read_audit_target", cause),
            try: async () =>
              await actorNamesFor(
                db,
                rows.map((row) => row.actorId)
              ),
          });

          const decoded = yield* decodeRows(rows, "read_audit_target");

          return decoded.map((row) => toAuditRow(row, nameFor(row, names)));
        })
      ),

    list: (filter) => withActiveDatabase((db) => listAuditRows(db, filter)),
  }) satisfies AuditRepositoryContract;
