import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type {
  AcademicsDatabaseReason,
  AcademicsError,
} from "./academics-errors";
import { academicsDatabaseError } from "./academics-errors";

export const inAcademicsTransaction = <A, R>(
  reason: AcademicsDatabaseReason,
  effect: Effect.Effect<A, AcademicsError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    academicsDatabaseError(reason, cause)
  );
