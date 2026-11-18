import type { Actor } from "@catalyst-v2/core/identity";
import { authorize } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { appErrorMessage, appErrorStatus } from "./admin.server";
import { runServerEffect } from "./effect-result.server";

/** The guard input. The core guard owns the shape of this object. */
type GuardInput = Parameters<typeof authorize>[0];

/**
 * Check the role, the permission, and the scope on the server.
 * A denial returns 403 and the guard has already written the denial row.
 */
export const requirePermission = async (
  input: GuardInput & { actor: Actor }
): Promise<void> => {
  const result = await runServerEffect(authorize(input));

  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
};

/** The grant set from the layout load. The screen hides a control with it. */
export const grantsOf = (actor: Actor): readonly string[] => actor.grants ?? [];

/**
 * The screen predicate. It reads the actor grant set.
 * It is not the security boundary. `requirePermission` checks the server.
 */
export const loadCan = (actor: Actor) => {
  const grants = grantsOf(actor);
  return (resource: string, action: string): boolean =>
    grants.includes(`${resource}:${action}`);
};
