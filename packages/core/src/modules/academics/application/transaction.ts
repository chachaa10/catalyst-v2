import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type {
  AcademicsDatabaseReason,
  AcademicsError,
} from "./academics-errors";
import { academicsDatabaseError } from "./academics-errors";

export const inAcademicsTransaction = <A, R>(
  reason: AcademicsDatabaseReason,
  effect: Effect.Effect<A, AcademicsError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? academicsDatabaseError(reason, cause)
        : cause
    )
  );
