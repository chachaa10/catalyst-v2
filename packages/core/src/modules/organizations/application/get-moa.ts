import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getMoa = Effect.fn("organizations.getMoa")(
  function* getMoa(input: { actor: Actor; moaId: string }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read MOAs.");
    }
    const repository = yield* OrganizationsRepository;
    const row = yield* repository.getMoa(input.moaId);
    if (row === null) {
      return yield* notFoundError("MOA not found.");
    }
    return row;
  }
);
