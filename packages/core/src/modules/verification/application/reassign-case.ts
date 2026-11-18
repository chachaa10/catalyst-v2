import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize, getActor } from "../../identity/identity.public";
import { VerificationRepository } from "./ports/verification-repository";

/**
 * A reassign needs a reason. The audit row holds the old and the new auditor,
 * and the old auditor loses access to the case.
 */
export const reassignCase = Effect.fn("verification.reassignCase")(
  function* reassignCase(input: {
    actor: Actor;
    auditorId: string;
    caseId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });
    const reason = input.reason.trim();
    if (reason.length === 0) {
      return yield* validationError("The reason is needed.");
    }
    const auditor = yield* getActor({ userId: input.auditorId });
    if (auditor?.role !== "auditor") {
      return yield* validationError("Choose an auditor account.");
    }
    const repository = yield* VerificationRepository;
    return yield* repository.reassignCase({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      auditorId: input.auditorId,
      caseId: input.caseId,
      reason,
    });
  }
);
