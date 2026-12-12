import { fail, redirect } from "@sveltejs/kit";

import { textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { settle } from "#lib/settle.ts";
import { auth } from "@/services";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  return { role: actor.role, user };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    await requireAdmin(request.headers);

    const formData = await request.formData();

    const name = textOf(formData, "name");

    if (name.length < 2) {
      return fail(400, {
        error: "Enter a display name with at least 2 characters.",
      });
    }

    const updated = await settle(
      async () =>
        await auth.api.updateUser({ body: { name }, headers: request.headers })
    );

    if (!updated.ok) {
      return fail(400, { error: appErrorMessage(updated.error) });
    }

    setFlash(cookies, "Profile saved.");

    return redirect(307, "/admin/settings/profile");
  },
} satisfies Actions;
