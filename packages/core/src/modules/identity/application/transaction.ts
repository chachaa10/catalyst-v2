import {
  mapTransactionFailure,
  withActiveDatabase,
} from "@core/shared/transaction";
import { Effect, Semaphore } from "effect";

import { identityDatabaseError } from "./identity-errors";
import type { IdentityDatabaseReason, IdentityError } from "./identity-errors";

const adminLimitSemaphore = Semaphore.makeUnsafe(1);

export const inIdentityTransaction = <A, R>(
  reason: IdentityDatabaseReason,
  effect: Effect.Effect<A, IdentityError, R>
) =>
  mapTransactionFailure(effect, (cause) =>
    identityDatabaseError(reason, cause)
  );

export const inIdentityAdminLimitTransaction = <A, R>(
  reason: IdentityDatabaseReason,
  effect: Effect.Effect<A, IdentityError, R>
) =>
  Semaphore.withPermit(adminLimitSemaphore)(
    inIdentityTransaction(
      reason,
      Effect.gen(function* inIdentityAdminLimitTransactionEffect() {
        yield* withActiveDatabase((db) =>
          Effect.tryPromise({
            catch: (cause) => identityDatabaseError(reason, cause),
            try: async () => {
              await db.execute(
                db.raw
                  .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-identity-admin-limit'), hashtext('active-admins'))`
                  .affectedCount()
                  .build()
              );
            },
          })
        );

        return yield* effect;
      })
    )
  );
