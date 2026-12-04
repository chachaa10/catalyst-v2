import { getActor, authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

export const assignCase = Effect.fn("verification.assignCase")(
  function* assignCase(input: {
    actor: Actor;
    auditorId: string;
    caseId: string;
  }) {
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });
    const auditor = yield* getActor({ userId: input.auditorId });

    if (auditor?.role !== "auditor") {
      return yield* validationError("Choose an auditor account.");
    }

    const repository = yield* VerificationRepository;

    return yield* repository.assignCase({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      auditorId: input.auditorId,
      caseId: input.caseId,
    });
  }
);
