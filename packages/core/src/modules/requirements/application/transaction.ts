import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type {
  RequirementsDatabaseReason,
  RequirementsError,
} from "./requirements-errors";
import { requirementsDatabaseError } from "./requirements-errors";

export const inRequirementsTransaction = <A, R>(
  reason: RequirementsDatabaseReason,
  effect: Effect.Effect<A, RequirementsError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? requirementsDatabaseError(reason, cause)
        : cause
    )
  );
