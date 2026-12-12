import { getActor, authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository.js";

export const assignCase = Effect.fn("verification.assignCase")(
  function* assignCase(input: {
    actor: Actor;
    company_managerId: string;
    caseId: string;
  }) {
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });

    const company_manager = yield* getActor({
      userId: input.company_managerId,
    });

    if (company_manager?.role !== "company_manager") {
      return yield* validationError("Choose an company_manager account.");
    }

    const repository = yield* VerificationRepository;

    return yield* repository.assignCase({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      company_managerId: input.company_managerId,
      caseId: input.caseId,
    });
  }
);
