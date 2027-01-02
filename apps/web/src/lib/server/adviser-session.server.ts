import { error } from "@sveltejs/kit";

import { loadRequestActor } from "#lib/server/request-identity.server.ts";

export const resolveSessionActor = async (locals: App.Locals) => {
  const { session } = locals;

  if (session === null) {
    error(401, "Sign in to continue.");
  }

  const loaded = await loadRequestActor(session.user.id);

  if (!loaded.ok) {
    error(503, "We could not load your account. Try again.");
  }

  if (loaded.value === null) {
    error(403, "This account is not active.");
  }

  return loaded.value;
};
