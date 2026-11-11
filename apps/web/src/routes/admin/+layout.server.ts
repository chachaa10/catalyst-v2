import { getActor } from "@catalyst-v2/core/identity";
import { error, redirect } from "@sveltejs/kit";

import { runtime } from "../../lib/server/runtime.server";
import { auth } from "../../services";
import type { LayoutServerLoad } from "./$types";

export const load = (async ({ request }) => {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    redirect(307, "/login");
  }

  const actor = await runtime.runPromise(getActor({ userId: session.user.id }));
  if (!actor || actor.role !== "admin") {
    error(403, "Forbidden");
  }

  return { actor, user: session.user };
}) satisfies LayoutServerLoad;
