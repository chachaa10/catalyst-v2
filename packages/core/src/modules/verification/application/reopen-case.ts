import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";
import {
  authorizeVerification,
  inVerificationTransaction,
} from "./transaction";
import {
  verificationForbiddenError,
  verificationValidationError,
} from "./verification-errors";

export const reopenCase = Effect.fn("verification.reopenCase")(
  function* reopenCase(input: {
    actor: Actor;
    caseId: string;
    reason: string;
  }) {
    yield* authorizeVerification({
      action: "reopen",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });

    if (input.actor.role !== "auditor") {
      return yield* verificationForbiddenError("action_not_allowed");
    }

    const reason = input.reason.trim();

    if (reason.length === 0) {
      return yield* verificationValidationError("the_reason_is_needed");
    }

    const repository = yield* VerificationRepository;

    return yield* inVerificationTransaction(
      "could_not_reopen_the_case",
      repository.reopenCase({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        caseId: input.caseId,
        reason,
      })
    );
  }
);
