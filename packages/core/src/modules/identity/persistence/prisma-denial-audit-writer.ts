import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import { trimReason } from "@core/modules/audit/domain/audit";
import type { DenialAuditWriter } from "@core/modules/identity/application/ports/denial-audit-writer";
import { databaseError } from "@core/shared/errors";
import { Effect } from "effect";

const isInputJsonValue = (
  value: unknown
): value is Prisma.InputJsonValue | null => {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isInputJsonValue);
  }

  if (typeof value === "object") {
    if ("toJSON" in value && typeof value.toJSON === "function") {
      return true;
    }

    return Object.values(value).every(isInputJsonValue);
  }

  return false;
};

export const createPrismaDenialAuditWriter = (
  db: Pick<Database, "auditEvent">
) =>
  ({
    append: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not write the denial row."),
        try: async () => {
          const { metadata } = input;

          const jsonMetadata =
            metadata === null ||
            metadata === undefined ||
            !isInputJsonValue(metadata)
              ? undefined
              : metadata;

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

          if (jsonMetadata !== undefined) {
            data.metadata = jsonMetadata;
          }

          await db.auditEvent.create({ data });
        },
      }),
  }) satisfies DenialAuditWriter["Service"];
