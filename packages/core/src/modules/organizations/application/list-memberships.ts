import type { MembershipStatus } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { organizationsForbiddenError } from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const listMemberships = Effect.fn("organizations.listMemberships")(
  function* listMemberships(input: {
    actor: Actor;
    search: string;
    status?: MembershipStatus;
  }) {
    const companyId =
      input.actor.scopeType === "company"
        ? (input.actor.scopeId ?? undefined)
        : undefined;

    yield* authorizeOrganizations({
      action: "read",
      actor: input.actor,
      resource: "membership",
      scope:
        companyId !== undefined && companyId !== ""
          ? { id: companyId, type: "company" }
          : null,
      targetType: "membership",
    });

    if (
      input.actor.role !== "auditor" &&
      input.actor.role !== "company_representative"
    ) {
      return yield* organizationsForbiddenError("action_not_allowed");
    }

    if (
      input.actor.role === "company_representative" &&
      (companyId === undefined || companyId.length === 0)
    ) {
      return [];
    }

    const repository = yield* OrganizationsRepository;

    const query: Parameters<typeof repository.listMemberships>[0] = {
      search: input.search,
    };

    if (companyId !== undefined) {
      query.companyId = companyId;
    }

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listMemberships(query);
  }
);
