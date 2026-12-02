import { redirect } from "@sveltejs/kit";

import { roleHomeFor } from "../lib/server/role-guard";
import type { PageServerLoad } from "./$types";

// Cache policy: the actor comes from the root layout and stays request-scoped.
// The entry page has no interactive read and no client cache. A signed-in user
// goes to the home page of the role. A guest sees the public landing page.
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  if (actor) {
    redirect(307, roleHomeFor(actor.role));
  }

  return {};
}) satisfies PageServerLoad;
