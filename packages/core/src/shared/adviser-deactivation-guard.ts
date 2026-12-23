import {
  AdviserDeactivationGuard,
  identityDatabaseError,
} from "@core/modules/identity/identity.public";
import { toBigIntId } from "@core/shared/keys";
import { Effect, Layer } from "effect";

import { withActiveDatabase } from "./transaction";

export const AdviserDeactivationGuardLive = Layer.succeed(
  AdviserDeactivationGuard,
  AdviserDeactivationGuard.of({
    blockersFor: (adviserId) =>
      withActiveDatabase((db) =>
        Effect.tryPromise({
          catch: (cause) =>
            identityDatabaseError("could_not_change_the_account", cause),
          try: async () => {
            const id = toBigIntId(adviserId) ?? -1n;

            const [activeAssignments, unfinishedPlacements] = await Promise.all(
              [
                db.adviserAssignment.count({
                  where: { adviserId: id, status: "active" },
                }),
                db.placement.count({
                  where: {
                    adviserId: id,
                    status: {
                      in: [
                        "pending_requirements",
                        "pending_deployment",
                        "active",
                        "pending_completion_review",
                      ],
                    },
                  },
                }),
              ]
            );

            return { activeAssignments, unfinishedPlacements };
          },
        })
      ),
  })
);
