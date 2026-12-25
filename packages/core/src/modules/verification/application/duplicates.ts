import { resolveDuplicateSchema } from "@core/modules/verification/verification.contract";
import type { Actor } from "@core/shared/actor";
import { DateTime, Effect, Schema } from "effect";

import { VerificationWorkflowRepository } from "./ports/verification-workflow-repository";
import { inVerificationTransaction } from "./transaction";

export type {
  DuplicateComparison,
  DuplicateComparisonCandidate,
  DuplicateComparisonSide,
  DuplicateHistoryEvent,
  DuplicateHistoryRequest,
} from "./ports/verification-workflow-repository";

export {
  findDuplicateCandidates,
  readDuplicateComparison,
  readDuplicateNames,
  syncDuplicateCandidates,
} from "@core/modules/verification/legacy-duplicates";

export const resolveDuplicate = Effect.fn("verification.resolveDuplicate")(
  function* resolveDuplicate(
    actor: Actor,
    input: typeof resolveDuplicateSchema.Type
  ) {
    const command = yield* Schema.decodeEffect(resolveDuplicateSchema)(input);

    if (actor.role !== "auditor") {
      return false;
    }

    const repository = yield* VerificationWorkflowRepository;
    const now = yield* DateTime.nowAsDate;

    return yield* inVerificationTransaction(
      "could_not_decide_the_request",
      repository.resolveDuplicate({
        actor,
        candidateCompanyId: command.candidateCompanyId,
        now,
        reason: command.reason,
        reference: command.reference,
        status: command.status,
      })
    );
  }
);
