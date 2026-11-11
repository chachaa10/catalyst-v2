import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { CompanyStatus } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const listCompanies = Effect.fn("organizations.listCompanies")(
  function* listCompanies(input: {
    actor: Actor;
    search: string;
    status?: CompanyStatus;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read companies.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.listCompanies({
      search: input.search,
      status: input.status,
    });
  }
);
