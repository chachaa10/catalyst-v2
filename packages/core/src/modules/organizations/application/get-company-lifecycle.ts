import type { Actor } from "@core/shared/actor";
import { DateTime, Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { organizationsNotFoundError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

const institutionScopeOf = (actor: Actor) =>
  actor.scopeType === "institution" ? actor.scopeId : null;

export const getCompanyLifecycle = Effect.fn(
  "organizations.getCompanyLifecycle"
)(function* getCompanyLifecycle(input: { actor: Actor; companyId: string }) {
  yield* authorizeOrganizations({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetId: input.companyId,
    targetType: "company",
  });

  if (input.actor.role !== "auditor" && input.actor.role !== "admin") {
    return yield* organizationsNotFoundError("company");
  }

  const repository = yield* OrganizationsRepository;
  const today = yield* DateTime.nowAsDate;

  const company = yield* repository.getCompanyLifecycle({
    companyId: input.companyId,
    institutionId: institutionScopeOf(input.actor),
    today,
  });

  if (company === null) {
    return yield* organizationsNotFoundError("company");
  }

  return company;
});
