import { runScheduledTransitions } from "@catalyst-v2/core/academics";
import { systemActorId } from "@catalyst-v2/core/identity";
import type { Actor } from "@core/shared/actor";
import { db } from "@/services";

import { settle } from "#lib/settle.ts";

import { runServerEffect } from "./effect-result.server";

export const runAcademicTransitions = async (now?: Date) => {
  const actorResult = await settle(async () => await systemActorId(db));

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
    userId: actorResult.value,
  };

  const input = now === undefined ? { actor } : { actor, now };
  const result = await runServerEffect(runScheduledTransitions(input));

  if (!result.ok) {
    console.error("Scheduled term transitions failed", result.error);

    return null;
  }

  return result.value;
};
