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

    const currentPassword = textOf(formData, "currentPassword");
    const newPassword = textOf(formData, "newPassword");
    const confirmPassword = textOf(formData, "confirmPassword");

    if (!currentPassword) {
      return fail(400, { error: "Enter your current password." });
    }

    if (!newPassword) {
      return fail(400, { error: "Enter a new password." });
    }

    if (newPassword !== confirmPassword) {
      return fail(400, { error: "The new passwords do not match." });
    }

    const changed = await settle(
      async () =>
        await auth.api.changePassword({
          body: { currentPassword, newPassword, revokeOtherSessions: true },
          headers: request.headers,
        })
    );

    if (!changed.ok) {
      return fail(400, { error: appErrorMessage(changed.error) });
    }

    setFlash(cookies, "Password changed.");

    return redirect(307, "/admin/settings/security");
  },
} satisfies Actions;
