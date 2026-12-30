import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository.js";
import { authorizeVerification } from "./transaction";
import { verificationForbiddenError } from "./verification-errors";

export const listCompanyManagers = Effect.fn(
  "verification.listCompanyManagers"
)(function* listCompanyManagers(input: { actor: Actor }) {
  yield* authorizeVerification({
    action: "assign",
    actor: input.actor,
    resource: "case",
    targetType: "case",
  });

  if (input.actor.role !== "admin") {
    return yield* verificationForbiddenError(
      "only_an_admin_can_assign_a_request"
    );
  }

  const repository = yield* VerificationRepository;

  return yield* repository.listCompanyManagers;
});
