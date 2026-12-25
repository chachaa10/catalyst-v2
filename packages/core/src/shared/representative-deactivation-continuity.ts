import { RepresentativeDeactivationContinuity } from "@core/modules/identity/application/ports/representative-deactivation-continuity";
import { identityDatabaseError } from "@core/modules/identity/identity.public";
import { vacateRepresentativeWith } from "@core/modules/verification/verification.public";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, Layer } from "effect";

export const RepresentativeDeactivationContinuityLive = Layer.succeed(
  RepresentativeDeactivationContinuity,
  RepresentativeDeactivationContinuity.of({
    vacateFor: (input) =>
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: (cause) =>
            identityDatabaseError("could_not_change_the_account", cause),
          try: async () => await vacateRepresentativeWith(db, input),
        })
      ),
  })
);
