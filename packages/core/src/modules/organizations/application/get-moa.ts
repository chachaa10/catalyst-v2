import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getMoa = Effect.fn("organizations.getMoa")(
  function* getMoa(input: { actor: Actor; moaId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "moa",
      targetId: input.moaId,
      targetType: "moa",
    });
    const repository = yield* OrganizationsRepository;
    const row = yield* repository.getMoa(input.moaId);
    if (row === null) {
      return yield* notFoundError("MOA not found.");
    }
    return row;
  }
);
