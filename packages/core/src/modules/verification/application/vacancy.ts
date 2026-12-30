import { AuthorityAccountWorkflow } from "@core/modules/identity/identity.public";
import { vacateRepresentativeSchema } from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import {
  inVerificationTransaction,
  authorizeVerification,
} from "./transaction";
import {
  verificationErrorFromIdentity,
  verificationForbiddenError,
  verificationValidationError,
} from "./verification-errors";

export type { RepresentativeVacancyOutcome } from "./ports/verification-workflow-repository";

export const vacateRepresentative = Effect.fn(
  "verification.vacateRepresentative"
)(function* vacateRepresentative(
  actor: Actor,
  input: typeof vacateRepresentativeSchema.Type
) {
  if (
    actor.role !== "auditor" ||
    actor.scopeType !== "institution" ||
    actor.scopeId === null
  ) {
    return yield* verificationForbiddenError("action_not_allowed");
  }

  const decoded = yield* Schema.decodeEffect(vacateRepresentativeSchema)(input);
  const reason = decoded.reason.trim();

  if (reason.length < 5) {
    return yield* verificationValidationError(
      "write_a_reason_with_5_characters_or_more"
    );
  }

  yield* authorizeVerification({
    action: "decide",
    actor,
    resource: "case",
    targetId: decoded.companyId ?? decoded.userId,
    targetType: "company",
  });

  const repository = yield* VerificationWorkflowRepository;
  const accounts = yield* AuthorityAccountWorkflow;
  const now = yield* DateTime.nowAsDate;

  return yield* inVerificationTransaction(
    "could_not_complete_the_action",
    Effect.gen(function* vacateRepresentativeTransaction() {
      const deactivated = yield* accounts
        .deactivateRepresentativeAccount({ userId: decoded.userId })
        .pipe(Effect.mapError(verificationErrorFromIdentity));

      if (!deactivated) {
        return yield* verificationForbiddenError("representative_vacant");
      }

      const outcome = yield* repository.vacateRepresentative({
        actorId: actor.userId,
        actorRole: actor.role,
        companyId: decoded.companyId ?? null,
        institutionId: actor.scopeId,
        now,
        reason,
        userId: decoded.userId,
      });

      return {
        ...outcome,
        auditEvents: [
          ...outcome.auditEvents,
          {
            action: "account.deactivated",
            actorId: actor.userId,
            actorRole: actor.role,
            outcome: "done" as const,
            reason,
            targetId: decoded.userId,
            targetType: "account",
          },
        ],
      };
    })
  );
});
