import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const getRepresentativeCompanyProfile = Effect.fn(
  "organizations.getRepresentativeCompanyProfile"
)(function* getRepresentativeCompanyProfile(input: { actor: Actor }) {
  yield* authorizeOrganizations({
    action: "read",
    actor: input.actor,
    resource: "company",
    targetType: "company",
  });

  if (input.actor.role !== "company_representative") {
    return null;
  }

  const repository = yield* OrganizationsRepository;

  return yield* repository.getRepresentativeCompanyProfile({
    actorId: input.actor.userId,
  });
});
