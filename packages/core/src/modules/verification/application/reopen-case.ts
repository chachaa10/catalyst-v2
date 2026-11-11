import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { VerificationRepository } from "./ports/verification-repository";

export const reopenCase = Effect.fn("verification.reopenCase")(
  function* reopenCase(input: {
    actor: Actor;
    caseId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can reopen a case.");
    }
    if (input.reason.trim().length === 0) {
      return yield* validationError("A reason is needed to reopen a case.");
    }
    const repository = yield* VerificationRepository;
    return yield* repository.reopenCase({
      actorId: input.actor.userId,
      caseId: input.caseId,
      reason: input.reason.trim(),
    });
  }
);
