import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { notFoundError } from "@core/shared/errors";
import type { AppError } from "@core/shared/errors";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository";

export const getCase = Effect.fn("verification.getCase")(
  function* getCase(input: { actor: Actor; caseId: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });
    const repository = yield* VerificationRepository;

    const auditorId =
      input.actor.role === "auditor" ? input.actor.userId : undefined;

    const row = yield* repository.getCase({ auditorId }, input.caseId);

    if (row === null) {
      const failure: AppError = notFoundError("Case not found.");

      return yield* failure;
    }

    return row;
  }
);
