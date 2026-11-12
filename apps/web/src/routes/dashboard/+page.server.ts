import { redirect } from "@sveltejs/kit";

import { roleHomeFor } from "../../lib/server/role-guard";
import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  if (!user) {
    redirect(307, "/login");
  }

  if (actor) {
    redirect(307, roleHomeFor(actor.role));
  }

  return { actor: null, user };
}) satisfies PageServerLoad;
