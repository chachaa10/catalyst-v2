import { fail } from "@sveltejs/kit";

import { requireAdmin } from "#lib/server/admin.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  return {
    account: { email: user.email, name: user.name, role: actor.role },
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    await requireAdmin(request.headers);

    return fail(403, {
      error:
        "Admin name changes require the school-authorized recovery or correction process.",
      fieldErrors: {},
    });
  },
} satisfies Actions;
