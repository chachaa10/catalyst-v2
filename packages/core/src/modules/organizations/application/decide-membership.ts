import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import type { MembershipDecision } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const decideMembership = Effect.fn("organizations.decideMembership")(
  function* decideMembership(input: {
    actor: Actor;
    decision: MembershipDecision;
    membershipId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can decide a membership.");
    }
    if (input.decision === "revoke" && input.reason.trim().length === 0) {
      return yield* validationError("A reason is needed to revoke access.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.decideMembership({
      actorId: input.actor.userId,
      decision: input.decision,
      membershipId: input.membershipId,
      reason: input.reason.trim(),
    });
  }
);
