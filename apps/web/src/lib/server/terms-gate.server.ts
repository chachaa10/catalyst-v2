import type { ActionResult } from "$app/forms";
import { getTermsStatus } from "@catalyst-v2/core/identity";
import type { Handle } from "@sveltejs/kit/hooks";

import { runServerEffect } from "./effect-result.server";

export const termsPath = "/terms-and-conditions";

const workspacePaths = [
  "/dashboard",
  "/admin",
  "/student",
  "/employer",
  "/auditor",
  "/adviser",
];

const routeGroup = /\([^/]+\)\//gu;

const isUnder = (path: string, root: string): boolean =>
  path === root || path.startsWith(`${root}/`);

export const termsGate: Handle = async ({ event, resolve }) => {
  const { session } = event.locals;
  const path = event.route.id?.replaceAll(routeGroup, "") ?? "";
  const needsCheck = workspacePaths.some((root) => isUnder(path, root));

  if (!session?.user.emailVerified || !needsCheck) {
    return resolve(event);
  }

  const state = await runServerEffect(getTermsStatus(session.user.id));
  if (!state.ok) {
    return new Response("Could not check Terms acceptance.", { status: 503 });
  }

  if (state.value.pending === null) {
    return resolve(event);
  }

  // A hook response bypasses the action serializer. Enhanced forms still
  // need the redirect result so the client can navigate to the Terms page.
  if (
    event.request.method === "POST" &&
    event.request.headers.get("x-sveltekit-action") === "true"
  ) {
    return Response.json({
      location: termsPath,
      status: 303,
      type: "redirect",
    } satisfies ActionResult);
  }

  return new Response(null, {
    headers: { location: termsPath },
    status: 303,
  });
};
