import type { Session } from "@catalyst-v2/auth";
import type { Actor, Role } from "@catalyst-v2/core/identity";
import { getActor } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { runtime } from "../runtime.server.js";

/**
 * Resolve the actor for a `+server.ts` route. A download route has no page
 * load, so it reads the session from the locals that the hook sets.
 */
export const actorForRequest = async (
  session: Session | null,
  role: Role
): Promise<Actor> => {
  if (!session) {
    error(401, "Sign in first.");
  }

  if (!session.user.emailVerified) {
    error(403, "Verify your email address first.");
  }

  const actor = await runtime.runPromise(getActor({ userId: session.user.id }));

  if (!actor) {
    error(403, "This account holds no role.");
  }

  if (actor.role !== role) {
    error(403, "This file belongs to another role.");
  }

  return actor;
};
