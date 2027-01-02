import type { CompanyStatus } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { OrganizationsRepository } from "./ports/organizations-repository";
import type {
  CompanyRow,
  OrganizationsRepositoryPort,
  PageRows,
} from "./ports/organizations-repository";

interface ListCompaniesInput {
  actor: Actor;
  search: string;
  status?: CompanyStatus;
}

const prepareListCompanies = Effect.fn("organizations.prepareListCompanies")(
  function* prepareListCompanies(input: ListCompaniesInput) {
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
      return null;
    }

    const query: Parameters<OrganizationsRepositoryPort["listCompanies"]>[0] = {
      search: input.search,
      viewer: { role: input.actor.role, userId: input.actor.userId },
    };

    if (companyId !== undefined) {
      query.companyId = companyId;
    }

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return query;
  }
);

export const listCompanies = Effect.fn("organizations.listCompanies")(
  function* listCompanies(input: ListCompaniesInput) {
    const query = yield* prepareListCompanies(input);

    if (query === null) {
      return [];
    }

    const repository = yield* OrganizationsRepository;

    return yield* repository.listCompanies(query);
  }
);

export const listCompaniesPage = Effect.fn("organizations.listCompaniesPage")(
  function* listCompaniesPage(
    input: ListCompaniesInput & { page: number; size: number }
  ) {
    const query = yield* prepareListCompanies(input);

    if (query === null) {
      return {
        page: 1,
        pageCount: 1,
        rows: [],
        size: input.size,
        total: 0,
      } satisfies PageRows<CompanyRow>;
    }

    const repository = yield* OrganizationsRepository;

    return yield* repository.listCompaniesPage({
      ...query,
      page: input.page,
      size: input.size,
    });
  }
);
