import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { authorize } from "../../identity/identity.public";
import { AcademicsRepository } from "./ports/academics-repository";

export const listAudit = Effect.fn("academics.listAudit")(
  function* listAudit(input: {
    actor: Actor;
    targetId: string;
    targetType: string;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "audit",
      targetId: input.targetId,
      targetType: input.targetType,
    });
    const repository = yield* AcademicsRepository;
    return yield* repository.auditFor(input.targetType, input.targetId);
  }
);
