import { getActor } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { VerificationRepository } from "./ports/verification-repository.js";
import {
  authorizeVerification,
  inVerificationTransaction,
} from "./transaction";
import {
  verificationErrorFromIdentity,
  verificationValidationError,
} from "./verification-errors";

export const assignCase = Effect.fn("verification.assignCase")(
  function* assignCase(input: {
    actor: Actor;
    company_managerId: string;
    caseId: string;
  }) {
    yield* authorizeVerification({
      action: "assign",
      actor: input.actor,
      resource: "case",
      targetId: input.caseId,
      targetType: "case",
    });

    const company_manager = yield* getActor({
      userId: input.company_managerId,
    }).pipe(Effect.mapError(verificationErrorFromIdentity));

    if (company_manager?.role !== "company_manager") {
      return yield* verificationValidationError(
        "choose_an_company_manager_account"
      );
    }

    const repository = yield* VerificationRepository;

    return yield* inVerificationTransaction(
      "could_not_assign_the_case",
      repository.assignCase({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        company_managerId: input.company_managerId,
        caseId: input.caseId,
      })
    );
  }
);
