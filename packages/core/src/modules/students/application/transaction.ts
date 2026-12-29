import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { mapTransactionFailure } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  studentDatabaseError,
  studentErrorFromIdentity,
} from "./student-errors";
import type { StudentDatabaseReason, StudentError } from "./student-errors";

export const authorizeStudent = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(studentErrorFromIdentity));

export const inStudentTransaction = <A, R, E = never>(
  reason: StudentDatabaseReason,
  effect: Effect.Effect<A, StudentError | E, R>
) =>
  mapTransactionFailure(effect, (cause) => studentDatabaseError(reason, cause));
