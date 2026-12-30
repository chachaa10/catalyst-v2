import type { MembershipDecision } from "@core/modules/organizations/domain/company-policy";
import { needsReason } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizeOrganizations } from "./authorize";
import { recordOrganizationAudits } from "./organization-events";
import {
  organizationsForbiddenError,
  organizationsValidationError,
} from "./organizations-errors";
import { OrganizationsRepository } from "./ports/organizations-repository";
import { inOrganizationsTransaction } from "./transaction";

export const decideMembership = Effect.fn("organizations.decideMembership")(
  function* decideMembership(input: {
    actor: Actor;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) {
    yield* authorizeOrganizations({
      action: "decide",
      actor: input.actor,
      resource: "membership",
      targetId: input.membershipId,
      targetType: "membership",
    });

    if (input.actor.role !== "auditor") {
      return yield* organizationsForbiddenError("action_not_allowed");
    }

    const reason = input.reason.trim();

    if (needsReason(input.decision) && reason.length === 0) {
      return yield* organizationsValidationError("reason_required");
    }

    const repository = yield* OrganizationsRepository;

    return yield* inOrganizationsTransaction(
      "decide_membership",
      Effect.gen(function* decideMembershipTransaction() {
        const outcome = yield* repository.decideMembership({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          decision: input.decision,
          membershipId: input.membershipId,
          reason,
        });

        yield* recordOrganizationAudits(
          outcome.auditEvents,
          "decide_membership"
        );

        return outcome.membership;
      })
    );
  }
);
