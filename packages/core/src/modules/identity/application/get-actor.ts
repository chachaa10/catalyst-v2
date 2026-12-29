import { grantKey } from "@core/modules/identity/domain/permissions";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { graduateGrant } from "./authorize";
import { IdentityRepository } from "./ports/identity-repository";

export const getActor = Effect.fn("identity.getActor")(
  function* getActor(input: { userId: string }) {
    const repository = yield* IdentityRepository;
    const grant = yield* repository.findActiveByUser(input.userId);

    if (grant === null) {
      return null;
    }

    const access =
      grant.role === "student"
        ? yield* repository.graduateAccess(
            grant.userId,
            yield* DateTime.nowAsDate
          )
        : "regular";

    if (access === "expired") {
      return null;
    }

    const rows = yield* repository.grantsForRole(grant.role);

    const actor: Actor = {
      assignmentId: grant.id,
      grants: rows
        .filter(
          (row) => row.allowed && (access !== "limited" || graduateGrant(row))
        )
        .map((row) => grantKey(row.resource, row.action)),
      role: grant.role,
      scopeId: grant.scopeId,
      scopeType: grant.scopeType,
      userId: grant.userId,
    };

    if (access === "limited") {
      actor.graduated = true;
    }

    return actor;
  }
);
