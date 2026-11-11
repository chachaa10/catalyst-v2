import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

export const listAudit = Effect.fn("academics.listAudit")(
  function* listAudit(input: {
    actor: Actor;
    targetId: string;
    targetType: string;
  }) {
    if (input.actor.role !== "admin") {
      return yield* forbiddenError("Only an admin can read the audit trail.");
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.auditFor(input.targetType, input.targetId);
  }
);
