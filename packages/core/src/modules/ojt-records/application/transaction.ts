import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type { OjtRecordsDatabaseReason } from "./errors/database";
import type { OjtRecordsError } from "./ojt-records-errors";
import { ojtRecordsDatabaseError } from "./ojt-records-errors";

export const inOjtRecordsTransaction = <A, R>(
  reason: OjtRecordsDatabaseReason,
  effect: Effect.Effect<A, OjtRecordsError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    ojtRecordsDatabaseError(reason, cause)
  );
