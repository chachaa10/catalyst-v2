import { runScheduledTransitions } from "@catalyst-v2/core/academics";
import { withActiveDatabase } from "@catalyst-v2/core/transaction";
import type { Actor } from "@core/shared/actor";
import { Data, Effect } from "effect";

import { runServerEffect } from "./effect-result.server";

class SystemActorReadError extends Data.TaggedError("SystemActorReadError")<{
  readonly cause: unknown;
}> {}

const findSystemActor = withActiveDatabase((db) =>
  Effect.tryPromise({
    catch: (cause) => new SystemActorReadError({ cause }),
    try: async () =>
      await db.user.findFirst({
        select: { id: true },
        where: { role: "admin", status: "active" },
      }),
  })
);

export const runAcademicTransitions = async (now?: Date) => {
  const actorResult = await runServerEffect(findSystemActor);

  if (!actorResult.ok) {
    console.error(
      "Scheduled term transitions could not resolve system actor",
      actorResult.error
    );

    return null;
  }

  if (actorResult.value === null) {
    return null;
  }

  const actor: Actor = {
    assignmentId: "",
    role: "admin",
    scopeId: null,
    scopeType: "institution",
    userId: String(actorResult.value.id),
  };

  const input = now === undefined ? { actor } : { actor, now };
  const result = await runServerEffect(runScheduledTransitions(input));

  if (!result.ok) {
    console.error("Scheduled term transitions failed", result.error);

    return null;
  }

  return result.value;
};
