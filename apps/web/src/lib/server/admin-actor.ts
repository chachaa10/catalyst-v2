import { getActor } from "@catalyst-v2/core/identity";
import { redirect } from "@sveltejs/kit";

import { auth } from "@/services";

import { requireRole } from "./actor";
import { runtime } from "./runtime.server";

export const loadAdminActor = async (headers: Headers) => {
  const session = await auth.api.getSession({ headers });

  if (!session) {
    redirect(307, "/login");
  }

  if (!session.user.emailVerified) {
    redirect(307, "/login?verify=1");
  }

  const loaded = await runtime.runPromise(
    getActor({ userId: session.user.id })
  );

  const actor = requireRole(loaded, "admin");

  return { actor, session };
};
