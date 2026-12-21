import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";
import { inVerificationTransaction } from "./transaction";

export const closeCasesForTerm = Effect.fn("verification.closeCasesForTerm")(
  function* closeCasesForTerm(input: { termId: string }) {
    const repository = yield* VerificationRepository;

    return yield* inVerificationTransaction(
      "could_not_close_the_cases",
      repository.closeCasesForTerm(input.termId)
    );
  }
);
