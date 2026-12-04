import { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { TermsRepository } from "./ports/terms-repository";

const termsChanged: (message: string) => Effect.Effect<never, AppError> = (
  message
) => Effect.fail(new AppError({ code: "CONFLICT", message }));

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
      return yield* termsChanged("The Terms changed. Read the current Terms.");
    }

    return result;
  }
);
