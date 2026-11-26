import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { grantKey } from "../domain/permissions";
import { IdentityRepository } from "./ports/identity-repository";

export const getActor = Effect.fn("identity.getActor")(
  function* getActor(input: { userId: string }) {
    const repository = yield* IdentityRepository;
    const grant = yield* repository.findActiveByUser(input.userId);

    if (grant === null) {
      return null;
    }

    const rows = yield* repository.grantsForRole(grant.role);

    return {
      assignmentId: grant.id,
      grants: rows
        .filter((row) => row.allowed)
        .map((row) => grantKey(row.resource, row.action)),
      role: grant.role,
      scopeId: grant.scopeId,
      scopeType: grant.scopeType,
      userId: grant.userId,
    } satisfies Actor;
  }
);
