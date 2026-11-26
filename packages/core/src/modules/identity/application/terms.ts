import { Effect } from "effect";

import { conflictError } from "../../../shared/errors";
import { TermsRepository } from "./ports/terms-repository";

export const getTermsStatus = Effect.fn("identity.getTermsStatus")(
  function* getTermsStatus(userId: string | null) {
    const repository = yield* TermsRepository;
    return yield* repository.status(userId);
  }
);

export const acceptTerms = Effect.fn("identity.acceptTerms")(
  function* acceptTerms(input: { userId: string; version: string }) {
    const repository = yield* TermsRepository;
    const result = yield* repository.accept(input.userId, input.version);
    if (result === "changed") {
      return yield* conflictError("The Terms changed. Read the current Terms.");
    }
  }
);
