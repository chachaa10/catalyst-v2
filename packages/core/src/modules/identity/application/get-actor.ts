import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { IdentityRepository } from "./ports/identity-repository";

export const getActor = Effect.fn("identity.getActor")(
  function* getActor(input: { userId: string }) {
    const repository = yield* IdentityRepository;
    const grant = yield* repository.findActiveByUser(input.userId);

    if (grant === null) {
      return null;
    }

    return {
      assignmentId: grant.id,
      role: grant.role,
      scopeId: grant.scopeId,
      scopeType: grant.scopeType,
      userId: grant.userId,
    } satisfies Actor;
  }
);
