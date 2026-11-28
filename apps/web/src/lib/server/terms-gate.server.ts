import { getTermsStatus } from "@catalyst-v2/core/identity";
import { error, redirect } from "@sveltejs/kit";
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
  const rpcRequest = isUnder(path, "/rpc");
  const needsCheck =
    rpcRequest || workspacePaths.some((root) => isUnder(path, root));

  if (!session?.user.emailVerified || !needsCheck) {
    return resolve(event);
  }

  const state = await runServerEffect(getTermsStatus(session.user.id));
  if (!state.ok) {
    if (rpcRequest) {
      return Response.json(
        { error: "Could not check Terms acceptance." },
        { status: 503 }
      );
    }

    error(503, "Could not check Terms acceptance.");
  }

  if (state.value.pending === null) {
    return resolve(event);
  }

  if (rpcRequest) {
    return Response.json(
      { error: "Accept the Terms and Conditions.", termsUrl: termsPath },
      { status: 403 }
    );
  }

  redirect(303, termsPath);
};
