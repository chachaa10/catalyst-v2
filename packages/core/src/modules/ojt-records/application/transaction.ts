import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type { OjtRecordsDatabaseReason } from "./errors/database";
import type { OjtRecordsError } from "./ojt-records-errors";
import { ojtRecordsDatabaseError } from "./ojt-records-errors";

export const inOjtRecordsTransaction = <A, R>(
  reason: OjtRecordsDatabaseReason,
  effect: Effect.Effect<A, OjtRecordsError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? ojtRecordsDatabaseError(reason, cause)
        : cause
    )
  );
