import { getActor } from "@catalyst-v2/core/identity";
import { error } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";

export const resolveSessionActor = async (locals: App.Locals) => {
  const { session } = locals;

  if (session === null) {
    error(401, "Sign in to continue.");
  }

  const loaded = await runServerEffect(getActor({ userId: session.user.id }));

  if (!loaded.ok) {
    error(503, "We could not load your account. Try again.");
  }

  if (loaded.value === null) {
    error(403, "This account is not active.");
  }

  return loaded.value;
};
