import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import type { MoaDecision } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

export const decideMoa = Effect.fn("organizations.decideMoa")(
  function* decideMoa(input: {
    actor: Actor;
    decision: MoaDecision;
    moaId: string;
    reason: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can decide a MOA.");
    }
    if (input.decision === "reject" && input.reason.trim().length === 0) {
      return yield* validationError("A reason is needed to reject a MOA.");
    }
    const repository = yield* OrganizationsRepository;
    return yield* repository.decideMoa({
      actorId: input.actor.userId,
      decision: input.decision,
      moaId: input.moaId,
      reason: input.reason.trim(),
    });
  }
);
