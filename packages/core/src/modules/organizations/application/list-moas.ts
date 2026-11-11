import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { MoaStatus } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const listMoas = Effect.fn("organizations.listMoas")(
  function* listMoas(input: {
    actor: Actor;
    search: string;
    status?: MoaStatus;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read MOAs.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.listMoas({
      search: input.search,
      status: input.status,
    });
  }
);
