import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { CompanyStatus } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const listCompanies = Effect.fn("organizations.listCompanies")(
  function* listCompanies(input: {
    actor: Actor;
    search: string;
    status?: CompanyStatus;
  }) {
    const companyId =
      input.actor.scopeType === "company"
        ? (input.actor.scopeId ?? undefined)
        : undefined;
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "company",
      scope: companyId ? { id: companyId, type: "company" } : null,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;
    return yield* repository.listCompanies({
      companyId,
      search: input.search,
      status: input.status,
    });
  }
);
