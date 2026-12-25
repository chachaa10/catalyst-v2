import type { CompanyLifecycleState } from "@core/modules/organizations/domain/company-lifecycle";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { OrganizationsRepository } from "./ports/organizations-repository";

const institutionScopeOf = (actor: Actor) =>
  actor.scopeType === "institution" ? actor.scopeId : null;

export const listCompanyDirectory = Effect.fn(
  "organizations.listCompanyDirectory"
)(function* listCompanyDirectory(input: {
  actor: Actor;
  search: string;
  status?: CompanyLifecycleState;
}) {
  yield* authorizeOrganizations({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });

  if (input.actor.role !== "auditor" && input.actor.role !== "admin") {
    return [];
  }

  const repository = yield* OrganizationsRepository;
  const today = yield* DateTime.nowAsDate;

  const query: Parameters<typeof repository.listCompanyLifecycle>[0] = {
    institutionId: institutionScopeOf(input.actor),
    search: input.search,
    today,
  };

  if (input.status !== undefined) {
    query.status = input.status;
  }

  return yield* repository.listCompanyLifecycle(query);
});
