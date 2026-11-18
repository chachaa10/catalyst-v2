import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import type {
  AuditInput,
  AuditOutcome,
  AuditSensitiveRead,
} from "../domain/audit";
import { AuditRepository } from "./ports/audit-repository";

/**
 * Append one audit row.
 * A business module calls this inside the transaction that holds the state
 * change, so the row and the change commit together.
 */
export const recordAuditEvent = Effect.fn("audit.recordAuditEvent")(
  function* recordAuditEvent(input: AuditInput) {
    const repository = yield* AuditRepository;
    return yield* repository.append(input);
  }
);

export interface SensitiveReadInput {
  actor: Actor;
  read: AuditSensitiveRead;
  requestId?: string | null;
  targetId: string;
  targetType: string;
}

/**
 * A sensitive read writes a row before the data leaves the server.
 * The row holds no reason and no content.
 */
export const recordSensitiveRead = Effect.fn("audit.recordSensitiveRead")(
  function* recordSensitiveRead(input: SensitiveReadInput) {
    const repository = yield* AuditRepository;
    return yield* repository.append({
      action: `${input.read}.read`,
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { read: input.read },
      outcome: "done" satisfies AuditOutcome,
      reason: null,
      requestId: input.requestId ?? null,
      targetId: input.targetId,
      targetType: input.targetType,
    });
  }
);
