import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { organizationsNotFoundError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getCompany = Effect.fn("organizations.getCompany")(
  function* getCompany(input: { actor: Actor; companyId: string }) {
    yield* authorizeOrganizations({
      action: "read",
      actor: input.actor,
      resource: "company",
      targetId: input.companyId,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;

    const row = yield* repository.getCompany(input.companyId, {
      role: input.actor.role,
      userId: input.actor.userId,
    });

    if (row === null) {
      return yield* organizationsNotFoundError("company");
    }

    return row;
  }
);
