import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { MembershipStatus } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const listMemberships = Effect.fn("organizations.listMemberships")(
  function* listMemberships(input: {
    actor: Actor;
    search: string;
    status?: MembershipStatus;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read memberships.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.listMemberships({
      search: input.search,
      status: input.status,
    });
  }
);
