import { getActor } from "@catalyst-v2/core/identity";
import { redirect } from "@sveltejs/kit";
import type { ServerLoad } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";

export const load: ServerLoad = async ({ locals }) => {
  const { session } = locals;

  if (!session) {
    redirect(303, "/login");
  }

  if (!session.user.emailVerified) {
    redirect(303, "/login?verify=1");
  }

  const loaded = await runServerEffect(getActor({ userId: session.user.id }));

  if (!loaded.ok || loaded.value === null) {
    redirect(303, "/login");
  }

  redirect(303, roleHomeFor(loaded.value.role));
};
