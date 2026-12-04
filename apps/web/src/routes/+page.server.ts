import { redirect } from "@sveltejs/kit";

import { roleHomeFor } from "@/lib/server/role-guard";

import type { PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  if (actor) {
    redirect(307, roleHomeFor(actor.role));
  }

  return {};
}) satisfies PageServerLoad;
