import { authorize } from "@core/modules/identity/identity.public";
import type { MembershipDecision } from "@core/modules/organizations/domain/company-policy";
import { needsReason } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

export const decideMembership = Effect.fn("organizations.decideMembership")(
  function* decideMembership(input: {
    actor: Actor;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "membership",
      targetId: input.membershipId,
      targetType: "membership",
    });
    const reason = input.reason.trim();

    if (needsReason(input.decision) && reason.length === 0) {
      return yield* validationError("The reason is needed.");
    }

    const repository = yield* OrganizationsRepository;

    return yield* repository.decideMembership({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      decision: input.decision,
      membershipId: input.membershipId,
      reason,
    });
  }
);
