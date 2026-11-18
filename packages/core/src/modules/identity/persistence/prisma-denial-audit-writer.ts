import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import { trimReason } from "../../audit/domain/audit";
import type { DenialAuditWriterShape } from "../application/ports/denial-audit-writer";

export const createPrismaDenialAuditWriter = (
  db: Pick<Database, "auditEvent">
): DenialAuditWriterShape => ({
  append: (input) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not write the denial row."),
      try: async () => {
        await db.auditEvent.create({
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
      },
    }),
});
