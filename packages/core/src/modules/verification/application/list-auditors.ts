import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

export const listAuditors = Effect.fn("verification.listAuditors")(
  function* listAuditors(input: { actor: Actor }) {
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetType: "case",
    });
    const repository = yield* VerificationRepository;

    return yield* repository.listAuditors;
  }
);
