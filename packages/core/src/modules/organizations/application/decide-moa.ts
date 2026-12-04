import { authorize } from "@core/modules/identity/identity.public";
import type { MoaDecision } from "@core/modules/organizations/domain/company-policy";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { OrganizationsRepository } from "./ports/organizations-repository";

export const decideMoa = Effect.fn("organizations.decideMoa")(
  function* decideMoa(input: {
    actor: Actor;
    decision: MoaDecision;
    moaId: string;
    reason: string;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "moa",
      targetId: input.moaId,
      targetType: "moa",
    });
    const reason = input.reason.trim();

    if (input.decision === "reject" && reason.length === 0) {
      return yield* validationError("The reason is needed.");
    }

    const repository = yield* OrganizationsRepository;

    return yield* repository.decideMoa({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      decision: input.decision,
      moaId: input.moaId,
      reason,
    });
  }
);
