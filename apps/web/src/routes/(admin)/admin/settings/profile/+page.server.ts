import { fail } from "@sveltejs/kit";

import { saveDisplayNameFromForm } from "#lib/features/account/settings.server.ts";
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

    const outcome = await saveDisplayNameFromForm({
      formData: await request.formData(),
      headers: request.headers,
    });

    if (!outcome.ok) {
      return fail(outcome.status, {
        error: outcome.error,
        fieldErrors: outcome.fieldErrors,
      });
    }

    return { saved: outcome.value };
  },
} satisfies Actions;
