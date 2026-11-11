import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { VerificationStatus } from "../domain/case-policy";
import { VerificationRepository } from "./ports/verification-repository";

export const listCases = Effect.fn("verification.listCases")(
  function* listCases(input: {
    actor: Actor;
    search: string;
    status?: VerificationStatus;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read cases.");
    }
    const repository = yield* VerificationRepository;
    return yield* repository.listCases({
      search: input.search,
      status: input.status,
    });
  }
);
