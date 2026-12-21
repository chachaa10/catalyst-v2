import type { ActionResult } from "$app/forms";
import { getActor } from "@catalyst-v2/core/identity";
import type { Handle } from "@sveltejs/kit/hooks";

import { runServerEffect } from "./effect-result.server";
import { accessForRouteId, decisionFor, noStoreHeaders } from "./role-guard";

export const workspaceGuard: Handle = async ({ event, resolve }) => {
  const access = accessForRouteId(event.route.id);

  if (access.kind === "public" || access.kind === "unmatched") {
    return await resolve(event);
  }

  const redirectTo = (location: string) => {
    if (
      event.request.method === "POST" &&
      event.request.headers.get("x-sveltekit-action") === "true"
    ) {
      return Response.json(
        {
          location,
          status: 303,
          type: "redirect",
        } satisfies ActionResult,
        { headers: noStoreHeaders }
      );
    }

    return new Response(null, {
      headers: { ...noStoreHeaders, location },
      status: 303,
    });
  };

  const { session } = event.locals;

  if (!session) {
    return redirectTo("/login");
  }

  if (!session.user.emailVerified) {
    return redirectTo("/login?verify=1");
  }

  const loaded = await runServerEffect(getActor({ userId: session.user.id }));

  const decision = decisionFor({
    access,
    actor: loaded.ok ? loaded.value : null,
    emailVerified: session.user.emailVerified,
    hasSession: true,
  });

  if (decision.kind === "redirect") {
    return redirectTo(decision.location);
  }

  if (decision.kind === "forbidden") {
    return new Response("Forbidden", {
      headers: {
        ...noStoreHeaders,
        "content-type": "text/plain; charset=utf-8",
      },
      status: 403,
    });
  }

  event.setHeaders(noStoreHeaders);

  return await resolve(event);
};
