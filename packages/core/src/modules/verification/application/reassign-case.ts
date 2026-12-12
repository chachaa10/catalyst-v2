import { authorize, getActor } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository.js";

export const reassignCase = Effect.fn("verification.reassignCase")(
  function* reassignCase(input: {
    actor: Actor;
    company_managerId: string;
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

    const company_manager = yield* getActor({
      userId: input.company_managerId,
    });

    if (company_manager?.role !== "company_manager") {
      const failure: AppError = validationError(
        "Choose an company_manager account."
      );

      return yield* failure;
    }

    const repository = yield* VerificationRepository;

    return yield* repository.reassignCase({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      company_managerId: input.company_managerId,
      caseId: input.caseId,
      reason,
    });
  }
);
