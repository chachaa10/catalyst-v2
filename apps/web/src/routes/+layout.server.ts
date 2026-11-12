import { getActor } from "@catalyst-v2/core/identity";
import { redirect } from "@sveltejs/kit";

import { runtime } from "../lib/server/runtime.server";
import { auth } from "../services";
import type { LayoutServerLoad } from "./$types";

const protectedPrefixes = [
  "/dashboard",
  "/admin",
  "/student",
  "/employer",
  "/auditor",
  "/adviser",
] as const;

const isUnder = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export const load = (async ({ request, url }) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    return { actor: null, user: null };
  }

  const needsVerification = protectedPrefixes.some((prefix) =>
    isUnder(url.pathname, prefix)
  );

  if (needsVerification && !session.user.emailVerified) {
    redirect(307, "/login?verify=1");
  }

  const actor = await runtime.runPromise(getActor({ userId: session.user.id }));

  return { actor, user: session.user };
}) satisfies LayoutServerLoad;
