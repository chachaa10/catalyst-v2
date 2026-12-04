import { authorize } from "@core/modules/identity/identity.public";
import type { VerificationStatus } from "@core/modules/verification/domain/case-policy";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

export const listCases = Effect.fn("verification.listCases")(
  function* listCases(input: {
    actor: Actor;
    search: string;
    status?: VerificationStatus;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "case",
      targetType: "case",
    });
    const repository = yield* VerificationRepository;

    return yield* repository.listCases({
      auditorId:
        input.actor.role === "auditor" ? input.actor.userId : undefined,
      search: input.search,
      status: input.status,
    });
  }
);
