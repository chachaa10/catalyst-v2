import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { VerificationRepository } from "./ports/verification-repository";

/** A reopen returns a rejected case to submitted and keeps the reason. */
export const reopenCase = Effect.fn("verification.reopenCase")(
  function* reopenCase(input: {
    actor: Actor;
    caseId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "reopen",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });
    const reason = input.reason.trim();
    if (reason.length === 0) {
      return yield* validationError("The reason is needed.");
    }
    const repository = yield* VerificationRepository;
    return yield* repository.reopenCase({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      caseId: input.caseId,
      reason,
    });
  }
);
