import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { VerificationRepository } from "./ports/verification-repository";

/**
 * An auditor reads the assigned cases only.
 * The admin holds the global scope and reads every case.
 */
export const getCase = Effect.fn("verification.getCase")(
  function* getCase(input: { actor: Actor; caseId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });
    const repository = yield* VerificationRepository;
    const auditorId =
      input.actor.role === "auditor" ? input.actor.userId : undefined;
    const row = yield* repository.getCase({ auditorId }, input.caseId);
    if (row === null) {
      return yield* notFoundError("Case not found.");
    }
    return row;
  }
);
