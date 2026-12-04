import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

export const closeCasesForTerm = Effect.fn("verification.closeCasesForTerm")(
  function* closeCasesForTerm(input: { termId: string }) {
    const repository = yield* VerificationRepository;

    return yield* repository.closeCasesForTerm(input.termId);
  }
);
