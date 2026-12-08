import { authorize } from "@core/modules/identity/identity.public";
import type { CompanyStatus } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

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
      scope:
        companyId !== undefined && companyId.length > 0
          ? { id: companyId, type: "company" }
          : null,
      targetType: "company",
    });
    const repository = yield* OrganizationsRepository;

    const query: Parameters<typeof repository.listCompanies>[0] = {
      search: input.search,
    };

    if (companyId !== undefined) {
      query.companyId = companyId;
    }

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listCompanies(query);
  }
);
