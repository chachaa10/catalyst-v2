import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  studentDatabaseError,
  studentErrorFromIdentity,
} from "./student-errors";
import type { StudentDatabaseReason, StudentError } from "./student-errors";

export const authorizeStudent = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(studentErrorFromIdentity));

export const inStudentTransaction = <A, R>(
  reason: StudentDatabaseReason,
  effect: Effect.Effect<A, StudentError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? studentDatabaseError(reason, cause)
        : cause
    )
  );
