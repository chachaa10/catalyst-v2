import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { getActor, authorize } from "../../identity/identity.public";
import { VerificationRepository } from "./ports/verification-repository";

/**
 * The admin assigns one auditor to a submitted case.
 * A case holds one auditor, so a new auditor needs a reassign.
 */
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
