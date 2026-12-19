import { fail, redirect } from "@sveltejs/kit";
import { Effect } from "effect";

import { failWith, textOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";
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

    const session = await settle(
      async () => await auth.api.getSession({ headers: request.headers })
    );

    const updated = await settle(
      async () =>
        await auth.api.updateUser({ body: { name }, headers: request.headers })
    );

    if (!updated.ok) {
      return fail(400, { error: appErrorMessage(updated.error) });
    }

    const outcome = await runServerEffect(
      decide({
        before: session.ok
          ? Effect.succeedSome(session.value?.user.name ?? null)
          : Effect.succeedNone,
        changes: (before, after) => [field("Display name", before, after)],
        cookies,
        noChangesText: (after) => `Display name updated to ${after}.`,
        text: (after) => `Display name updated to ${after}.`,
        title: "Profile updated",
        write: Effect.succeed(name),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, "/admin/settings/profile");
  },
} satisfies Actions;
