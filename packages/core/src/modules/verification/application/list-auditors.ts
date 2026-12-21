import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository.js";
import { authorizeVerification } from "./transaction";

export const listCompanyManagers = Effect.fn(
  "verification.listCompanyManagers"
)(function* listCompanyManagers(input: { actor: Actor }) {
  yield* authorizeVerification({
    action: "assign",
    actor: input.actor,
    resource: "case",
    targetType: "case",
  });
  const repository = yield* VerificationRepository;

  return yield* repository.listCompanyManagers;
});
