import { authorize, getActor } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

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
      const failure: AppError = validationError("The reason is needed.");

      return yield* failure;
    }

    const auditor = yield* getActor({ userId: input.auditorId });

    if (auditor?.role !== "auditor") {
      const failure: AppError = validationError("Choose an auditor account.");

      return yield* failure;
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
