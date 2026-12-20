import { mapTransactionFailure } from "@core/shared/transaction";
import type { Effect } from "effect";

import type {
  OrganizationsDatabaseReason,
  OrganizationsError,
} from "./organizations-errors";
import { organizationsDatabaseError } from "./organizations-errors";

export const inOrganizationsTransaction = <A, R>(
  reason: OrganizationsDatabaseReason,
  effect: Effect.Effect<A, OrganizationsError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    organizationsDatabaseError(reason, cause)
  );
