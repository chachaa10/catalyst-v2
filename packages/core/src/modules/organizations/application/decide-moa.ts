import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type { MoaDecision } from "../domain/company-policy";
import { OrganizationsRepository } from "./ports/organizations-repository";

/**
 * The auditor decides a MOA. The admin holds no MOA decide grant, so the guard
 * denies the admin and writes the denial row.
 */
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
