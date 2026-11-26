import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getCompany = Effect.fn("organizations.getCompany")(
  function* getCompany(input: { actor: Actor; companyId: string }) {
    yield* authorize({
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
      return yield* notFoundError("Company not found.");
    }
    return row;
  }
);
