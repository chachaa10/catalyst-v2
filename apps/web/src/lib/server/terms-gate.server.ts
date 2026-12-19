import type { ActionResult } from "$app/forms";
import { termsAcknowledgement } from "@catalyst-v2/core/identity";
import type { Handle } from "@sveltejs/kit/hooks";

import { runServerEffect } from "./effect-result.server";
import { accessForRouteId, noStoreHeaders } from "./role-guard";

const termsPath = "/terms-and-conditions";

export const termsGate: Handle = async ({ event, resolve }) => {
  const { session } = event.locals;
  const access = accessForRouteId(event.route.id);

  if (session?.user.emailVerified !== true || access.kind !== "private") {
    return await resolve(event);
  }

  const state = await runServerEffect(termsAcknowledgement(session.user.id));

  if (!state.ok) {
    return new Response("Could not check Terms acceptance.", {
      headers: noStoreHeaders,
      status: 503,
    });
  }

  if (state.value.hold === null) {
    return await resolve(event);
  }

  if (
    event.request.method === "POST" &&
    event.request.headers.get("x-sveltekit-action") === "true"
  ) {
    return Response.json(
      {
        location: termsPath,
        status: 303,
        type: "redirect",
      } satisfies ActionResult,
      { headers: noStoreHeaders }
    );
  }

  return new Response(null, {
    headers: { ...noStoreHeaders, location: termsPath },
    status: 303,
  });
};
