import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import type { MembershipStatus } from "../domain/company-policy";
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
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "membership",
      scope: companyId ? { id: companyId, type: "company" } : null,
      targetType: "membership",
    });
    const repository = yield* OrganizationsRepository;
    return yield* repository.listMemberships({
      companyId,
      search: input.search,
      status: input.status,
    });
  }
);
