import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

/**
 * The term end closes each undecided case as closed_unapproved (BR-090).
 * The term close calls this inside its transaction. No actor acts, so no guard
 * applies. The reason records the system close.
 */
export const closeCasesForTerm = Effect.fn("verification.closeCasesForTerm")(
  function* closeCasesForTerm(input: { termId: string }) {
    const repository = yield* VerificationRepository;
    return yield* repository.closeCasesForTerm(input.termId);
  }
);
