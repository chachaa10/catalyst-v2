import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getCompany = Effect.fn("organizations.getCompany")(
  function* getCompany(input: { actor: Actor; companyId: string }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read companies.");
    }
    const repository = yield* OrganizationsRepository;
    const row = yield* repository.getCompany(input.companyId);
    if (row === null) {
      return yield* notFoundError("Company not found.");
    }
    return row;
  }
);
