import { vacateRepresentativeSchema } from "@core/modules/verification/verification.contract";
import { DateTime, Effect, Schema } from "effect";

import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import { inVerificationTransaction } from "./transaction";

export type { RepresentativeVacancyOutcome } from "./ports/verification-workflow-repository";

export const vacateRepresentative = Effect.fn(
  "verification.vacateRepresentative"
)(function* vacateRepresentative(
  input: typeof vacateRepresentativeSchema.Type
) {
  const decoded = yield* Schema.decodeEffect(vacateRepresentativeSchema)(input);
  const repository = yield* VerificationWorkflowRepository;
  const now = yield* DateTime.nowAsDate;

  return yield* inVerificationTransaction(
    "could_not_complete_the_action",
    repository.vacateRepresentative({
      actorId: decoded.actorId,
      now,
      reason: decoded.reason,
      userId: decoded.userId,
    })
  );
});
