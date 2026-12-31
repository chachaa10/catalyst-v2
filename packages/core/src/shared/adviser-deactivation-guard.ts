import { and } from "@catalyst-v2/db";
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
                db.orm.public.AdviserAssignment.where({
                  adviserId: id,
                  status: "active",
                })
                  .aggregate((a) => ({ total: a.count() }))
                  .then((r) => r.total),
                db.orm.public.Placement.where((x) =>
                  and(
                    x.adviserId.eq(id),
                    x.status.in([
                      "pending_requirements",
                      "pending_deployment",
                      "active",
                      "pending_completion_review",
                    ])
                  )
                )
                  .aggregate((a) => ({ total: a.count() }))
                  .then((r) => r.total),
              ]
            );

            return { activeAssignments, unfinishedPlacements };
          },
        })
      ),
  })
);
