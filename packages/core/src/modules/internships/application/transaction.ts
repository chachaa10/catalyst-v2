import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  internshipDatabaseError,
  internshipErrorFromIdentity,
} from "./internship-errors";
import type {
  InternshipDatabaseReason,
  InternshipError,
} from "./internship-errors";

export const authorizeInternship = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(internshipErrorFromIdentity));

export const inInternshipTransaction = <A, R>(
  reason: InternshipDatabaseReason,
  effect: Effect.Effect<A, InternshipError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? internshipDatabaseError(reason, cause)
        : cause
    )
  );
