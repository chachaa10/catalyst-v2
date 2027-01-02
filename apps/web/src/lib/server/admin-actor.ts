import { redirect } from "@sveltejs/kit";

import { auth } from "@/services";

import { requireRole } from "./actor";
import {
  loadRequestActor,
  resolveRequestSession,
} from "./request-identity.server";

export const loadAdminActor = async (headers: Headers) => {
  const session = await resolveRequestSession(
    headers,
    async () => await auth.api.getSession({ headers })
  );

  if (!session) {
    redirect(307, "/login");
  }

  if (!session.user.emailVerified) {
    redirect(307, "/login?verify=1");
  }

  const loaded = await loadRequestActor(session.user.id);

  if (!loaded.ok) {
    throw loaded.error;
  }

  const actor = requireRole(loaded.value, "admin");

  return { actor, session };
};
