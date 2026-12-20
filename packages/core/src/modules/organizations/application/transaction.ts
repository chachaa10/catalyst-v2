import { TransactionError, withTransaction } from "@core/shared/transaction";
import { Effect } from "effect";

import type {
  OrganizationsDatabaseReason,
  OrganizationsError,
} from "./organizations-errors";
import { organizationsDatabaseError } from "./organizations-errors";

export const inOrganizationsTransaction = <A, R>(
  reason: OrganizationsDatabaseReason,
  effect: Effect.Effect<A, OrganizationsError, R>
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError
        ? organizationsDatabaseError(reason, cause)
        : cause
    )
  );
