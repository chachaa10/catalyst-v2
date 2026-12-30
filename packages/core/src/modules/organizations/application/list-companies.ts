import type { CompanyStatus } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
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

    yield* authorizeOrganizations({
      action: "read",
      actor: input.actor,
      resource: "company",
      scope:
        companyId !== undefined && companyId.length > 0
          ? { id: companyId, type: "company" }
          : null,
      targetType: "company",
    });

    if (
      input.actor.role === "company_representative" &&
      (companyId === undefined || companyId.length === 0)
    ) {
      return [];
    }

    const repository = yield* OrganizationsRepository;

    const query: Parameters<typeof repository.listCompanies>[0] = {
      search: input.search,
      viewer: { role: input.actor.role, userId: input.actor.userId },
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
