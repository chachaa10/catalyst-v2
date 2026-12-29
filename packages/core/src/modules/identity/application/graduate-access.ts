import { DateTime, Effect } from "effect";

import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

export const deactivateExpiredGraduates = Effect.fn(
  "identity.deactivateExpiredGraduates"
)(function* deactivateExpiredGraduates(now?: Date) {
  const repository = yield* IdentityRepository;
  const at = now ?? (yield* DateTime.nowAsDate);

  return yield* inIdentityTransaction(
    "could_not_change_the_account",
    repository.deactivateGraduates(at)
  );
});
