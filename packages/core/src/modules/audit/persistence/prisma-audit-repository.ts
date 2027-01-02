import { all, and, not, or } from "@catalyst-v2/db";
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
    : null;

  return {
    action: input.action,
    actorId: toBigIntId(input.actorId),
    actorRole: input.actorRole,
    entityId: numericTarget,
    entitySlug: numericTarget === null ? targetId : null,
    entityType: input.targetType,
    newValues: { ...metadata, outcome: input.outcome },
    previousValues,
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
  client: DatabaseClient,
  input: AuditInput
) => {
  await client.orm.public.AuditLog.create(auditDataFor(input));
};

const actorNameFor = async (db: DatabaseClient, actorId: bigint | null) => {
  if (actorId === null) {
    return null;
  }

  const actor = await db.orm.public.User.select("name")
    .where({ id: actorId })
    .first();

  return actor?.name ?? null;
};

const actorNamesFor = async (
  db: DatabaseClient,
  actorIds: (bigint | null)[]
) => {
  const names = new Map<string, string>();
  const ids = [...new Set(actorIds.filter((id) => id !== null))];

  if (ids.length === 0) {
    return names;
  }

  const actors = await db.orm.public.User.select("id", "name")
    .where((u) => u.id.in(ids))
    .all();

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

const nameFor = (
  row: { readonly actorId: bigint | null },
  names: Map<string, string>
) => (row.actorId === null ? null : (names.get(String(row.actorId)) ?? null));

const matchesOutcome = (row: AuditRow, outcome: string | null) =>
  outcome === null || row.outcome === outcome;

type AuditLogRowInput = Awaited<
  ReturnType<DatabaseClient["orm"]["public"]["AuditLog"]["all"]>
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
  reason: "append_audit_row" | "read_audit_target" | "read_audit_trail"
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
    const {
      action,
      actorId,
      targetType,
      targetId,
      from,
      to,
      outcome,
      allRows,
      limit,
      page,
    } = filter;

    const outcomeFilter = hasText(outcome) ? outcome : null;

    const offset = (page - 1) * limit;
    const paginate = outcomeFilter === null && allRows !== true;

    const { adminVisibility } = filter;

    const base = db.orm.public.AuditLog.with(
      (q) => hasText(action) && q.where((a) => a.action.eq(action))
    )
      .with(
        (q) =>
          hasText(actorId) &&
          q.where((a) => a.actorId.eq(toBigIntId(actorId) ?? -1n))
      )
      .with(
        (q) =>
          hasText(targetType) && q.where((a) => a.entityType.eq(targetType))
      )
      .with(
        (q) =>
          hasText(targetId) &&
          (isNumericId(targetId)
            ? q.where((a) => a.entityId.eq(toBigIntId(targetId)))
            : q.where((a) => a.entitySlug.eq(targetId)))
      )
      .with(
        (q) => hasText(from) && q.where((a) => a.createdAt.gte(new Date(from)))
      )
      .with(
        (q) => hasText(to) && q.where((a) => a.createdAt.lte(inclusiveEnd(to)))
      )
      .with((q) => {
        if (adminVisibility === undefined) {
          return false;
        }

        const targetTypes = [...adminVisibility.targetTypes];

        const hiddenPrefixes = adminVisibility.hiddenActionPrefixes.map(
          (prefix) => `${prefix}%`
        );

        return q.where((a, { fns }) => {
          const denied =
            fns.raw`${a.newValues} ->> 'outcome' = 'denied'`.returns(
              "pg/bool@1"
            );

          const notHidden =
            hiddenPrefixes.length === 0
              ? all()
              : not(
                  or(...hiddenPrefixes.map((prefix) => a.action.like(prefix)))
                );

          return and(
            or(a.entityType.in(targetTypes), denied),
            or(notHidden, denied)
          );
        });
      });

    const [rows, total] = yield* Effect.tryPromise({
      catch: (cause) => auditDatabaseError("read_audit_trail", cause),
      try: async () =>
        await Promise.all([
          base
            .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
            .with((q) => paginate && q.limit(limit).offset(offset))
            .all(),
          base.aggregate((a) => ({ total: a.count() })),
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
        paginate || allRows === true
          ? filtered
          : filtered.slice(offset, offset + limit),
      total: outcomeFilter === null ? total.total : filtered.length,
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
              const createdRow = await db.orm.public.AuditLog.create(
                auditDataFor(input)
              );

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

    appendMany: (inputs) =>
      withActiveDatabase((db) =>
        Effect.gen(function* appendManyAudit() {
          if (inputs.length === 0) {
            return [];
          }

          const { created, names } = yield* Effect.tryPromise({
            catch: (cause) => auditDatabaseError("append_audit_row", cause),
            try: async () => {
              const createdRows = await db.orm.public.AuditLog.createAll(
                inputs.map(auditDataFor)
              );

              return {
                created: createdRows,
                names: await actorNamesFor(
                  db,
                  createdRows.map((row) => row.actorId)
                ),
              };
            },
          });

          const decoded = yield* decodeRows(created, "append_audit_row");

          return decoded.map((row) => toAuditRow(row, nameFor(row, names)));
        })
      ),

    archiveBefore: (cutoff) =>
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: (cause) => auditDatabaseError("archive_audit_rows", cause),
          try: async () =>
            await db.orm.public.AuditLog.where((a) =>
              a.createdAt.lt(cutoff)
            ).deleteAndCount(),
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
              await db.orm.public.AuditLog.where((a) =>
                and(
                  a.entityType.eq(input.targetType),
                  numeric === null
                    ? a.entitySlug.eq(input.targetId)
                    : a.entityId.eq(numeric)
                )
              )
                .orderBy((a) => a.createdAt.desc())
                .limit(200)
                .all(),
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
