import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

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
