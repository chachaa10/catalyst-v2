import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import { VerificationRepository } from "./ports/verification-repository";

export const getCase = Effect.fn("verification.getCase")(
  function* getCase(input: { actor: Actor; caseId: string }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read cases.");
    }
    const repository = yield* VerificationRepository;
    const row = yield* repository.getCase(input.caseId);
    if (row === null) {
      return yield* notFoundError("Case not found.");
    }
    return row;
  }
);
