import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  reportingDatabaseError,
  reportingErrorFromIdentity,
} from "./reporting-errors";
import type {
  ReportingDatabaseReason,
  ReportingError,
} from "./reporting-errors";

export const authorizeReporting = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(reportingErrorFromIdentity));

export const inReportingTransaction = <A, R>(
  reason: ReportingDatabaseReason,
  effect: Effect.Effect<A, ReportingError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? reportingDatabaseError(reason, cause)
        : cause
    )
  );
