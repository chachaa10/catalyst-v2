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
  verificationForbiddenError,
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

    if (input.actor.role !== "admin") {
      return yield* verificationForbiddenError(
        "only_an_admin_can_assign_a_request"
      );
    }

    const auditor = yield* getActor({
      userId: input.company_managerId,
    }).pipe(Effect.mapError(verificationErrorFromIdentity));

    if (auditor?.role !== "auditor") {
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
