import type { Actor } from "@catalyst-v2/core/identity";
import { authorize } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "./admin.server";
import { runServerEffect } from "./effect-result.server";

type GuardInput = Parameters<typeof authorize>[0];

export const requirePermission = async (
  input: GuardInput & { actor: Actor }
) => {
  const result = await runServerEffect(authorize(input));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
};

export const grantsOf = (actor: Actor) => actor.grants ?? [];

export const loadCan = (actor: Actor) => {
  const grants = grantsOf(actor);

  return (resource: string, action: string) =>
    grants.includes(`${resource}:${action}`);
};
