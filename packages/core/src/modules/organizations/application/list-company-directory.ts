import type { CompanyLifecycleState } from "@core/modules/organizations/domain/company-lifecycle";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { OrganizationsRepository } from "./ports/organizations-repository";
import type {
  CompanyDirectoryRow,
  OrganizationsRepositoryPort,
  PageRows,
} from "./ports/organizations-repository";

const institutionScopeOf = (actor: Actor) =>
  actor.scopeType === "institution" ? actor.scopeId : null;

interface ListCompanyDirectoryInput {
  actor: Actor;
  search: string;
  status?: CompanyLifecycleState;
}

const prepareListCompanyDirectory = Effect.fn(
  "organizations.prepareListCompanyDirectory"
)(function* prepareListCompanyDirectory(input: ListCompanyDirectoryInput) {
  yield* authorizeOrganizations({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });

  if (input.actor.role !== "auditor") {
    return null;
  }

  const today = yield* DateTime.nowAsDate;

  const query: Parameters<
    OrganizationsRepositoryPort["listCompanyLifecycle"]
  >[0] = {
    institutionId: institutionScopeOf(input.actor),
    search: input.search,
    today,
  };

  if (input.status !== undefined) {
    query.status = input.status;
  }

  return query;
});

export const listCompanyDirectory = Effect.fn(
  "organizations.listCompanyDirectory"
)(function* listCompanyDirectory(input: ListCompanyDirectoryInput) {
  const query = yield* prepareListCompanyDirectory(input);

  if (query === null) {
    return [];
  }

  const repository = yield* OrganizationsRepository;

  return yield* repository.listCompanyLifecycle(query);
});

export const listCompanyDirectoryPage = Effect.fn(
  "organizations.listCompanyDirectoryPage"
)(function* listCompanyDirectoryPage(
  input: ListCompanyDirectoryInput & { page: number; size: number }
) {
  const query = yield* prepareListCompanyDirectory(input);

  if (query === null) {
    return {
      page: 1,
      pageCount: 1,
      rows: [],
      size: input.size,
      total: 0,
    } satisfies PageRows<CompanyDirectoryRow>;
  }

  const repository = yield* OrganizationsRepository;

  return yield* repository.listCompanyLifecyclePage({
    ...query,
    page: input.page,
    size: input.size,
  });
});
