import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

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
      return yield* validationError("The reason is needed.") satisfies AppError;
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
