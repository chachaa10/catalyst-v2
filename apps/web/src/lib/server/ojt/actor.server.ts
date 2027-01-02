import type { Session } from "@catalyst-v2/auth";
import type { Role } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { loadRequestActor } from "@/lib/server/request-identity.server.js";

export const actorForRequest = async (session: Session | null, role: Role) => {
  if (!session) {
    error(401, "Sign in first.");
  }

  if (!session.user.emailVerified) {
    error(403, "Verify your email address first.");
  }

  const loaded = await loadRequestActor(session.user.id);

  if (!loaded.ok) {
    throw loaded.error;
  }

  const actor = loaded.value;

  if (!actor) {
    error(403, "This account holds no role.");
  }

  if (actor.role !== role) {
    error(403, "This file belongs to another role.");
  }

  return actor;
};
