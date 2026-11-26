import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import { VerificationRepository } from "./ports/verification-repository";

/** The admin picks one auditor from the active auditor accounts. */
export const listAuditors = Effect.fn("verification.listAuditors")(
  function* listAuditors(input: { actor: Actor }) {
    yield* authorize({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetType: "case",
    });
    const repository = yield* VerificationRepository;
    return yield* repository.listAuditors();
  }
);
