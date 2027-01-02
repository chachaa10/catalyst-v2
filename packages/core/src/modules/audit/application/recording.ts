import type {
  AuditInput,
  AuditOutcome,
  AuditSensitiveRead,
} from "@core/modules/audit/domain/audit";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { AuditRepository } from "./ports/audit-repository";

export const recordAuditEvent = Effect.fn("audit.recordAuditEvent")(
  function* recordAuditEvent(input: AuditInput) {
    const repository = yield* AuditRepository;

    return yield* repository.append(input);
  }
);

export const recordAuditEvents = Effect.fn("audit.recordAuditEvents")(
  function* recordAuditEvents(inputs: readonly AuditInput[]) {
    if (inputs.length === 0) {
      return [];
    }

    const repository = yield* AuditRepository;

    return yield* repository.appendMany(inputs);
  }
);

export interface SensitiveReadInput {
  actor: Actor;
  read: AuditSensitiveRead;
  requestId?: string | null;
  targetId: string;
  targetType: string;
}

export const recordSensitiveRead = Effect.fn("audit.recordSensitiveRead")(
  function* recordSensitiveRead(input: SensitiveReadInput) {
    const repository = yield* AuditRepository;

    return yield* repository.append({
      action: `${input.read}.read`,
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      metadata: { read: input.read },
      outcome: "done" satisfies AuditOutcome,
      previousValues: null,
      reason: null,
      requestId: input.requestId ?? null,
      targetId: input.targetId,
      targetType: input.targetType,
    });
  }
);
