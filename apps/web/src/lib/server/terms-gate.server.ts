import type { ActionResult } from "$app/forms";
import { termsAcknowledgement } from "@catalyst-v2/core/identity";
import type { Handle } from "@sveltejs/kit/hooks";

import { runServerEffect } from "./effect-result.server";
import { accessForRouteId, noStoreHeaders } from "./role-guard";

const termsPath = "/terms-and-conditions";

export interface TermsGateSession {
  readonly user: {
    readonly birthday?: Date | null | undefined;
    readonly emailVerified: boolean;
    readonly gender?: string | null | undefined;
    readonly id: string;
    readonly phoneNumber?: string | null | undefined;
  };
}

export interface TermsGateInput {
  readonly request: Request;
  readonly resolve: () => Promise<Response>;
  readonly routeId: string | null;
  readonly session: TermsGateSession | null;
}

export const evaluateTermsGate = async (input: TermsGateInput) => {
  const access = accessForRouteId(input.routeId);
  const { session } = input;

  if (session?.user.emailVerified !== true || access.kind !== "private") {
    return await input.resolve();
  }

  const state = await runServerEffect(termsAcknowledgement(session.user.id));

  if (!state.ok) {
    return new Response("Could not check Terms acceptance.", {
      headers: noStoreHeaders,
      status: 503,
    });
  }

  const needsOnboarding =
    access.role === "student" &&
    input.routeId !== "/(student)/student/onboarding" &&
    ((session.user.birthday ?? null) === null ||
      (session.user.gender ?? "").trim() === "" ||
      (session.user.phoneNumber ?? "").trim() === "");

  const location =
    state.value.hold === null ? "/student/onboarding" : termsPath;

  if (state.value.hold === null && !needsOnboarding) {
    return await input.resolve();
  }

  if (
    input.request.method === "POST" &&
    input.request.headers.get("x-sveltekit-action") === "true"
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

export const termsGate: Handle = async ({ event, resolve }) =>
  await evaluateTermsGate({
    request: event.request,
    resolve: async () => await resolve(event),
    routeId: event.route.id,
    session: event.locals.session,
  });
