import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type {
  RequirementsDatabaseReason,
  RequirementsError,
} from "./requirements-errors";
import { requirementsDatabaseError } from "./requirements-errors";

export const inRequirementsTransaction = <A, R>(
  reason: RequirementsDatabaseReason,
  effect: Effect.Effect<A, RequirementsError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    requirementsDatabaseError(reason, cause)
  );
