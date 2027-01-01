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
  readonly onHold?: (state: App.TermsHoldState) => void;
  readonly request: Request;
  readonly resolve: () => Promise<Response>;
  readonly routeId: string | null;
  readonly session: TermsGateSession | null;
}

const redirectResponse = (location: string, request: Request) => {
  if (
    request.method === "POST" &&
    request.headers.get("x-sveltekit-action") === "true"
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

  if (needsOnboarding) {
    return redirectResponse("/student/onboarding", input.request);
  }

  if (state.value.hold === null) {
    return await input.resolve();
  }

  if (input.request.method !== "GET" && input.request.method !== "HEAD") {
    return redirectResponse(termsPath, input.request);
  }

  input.onHold?.({
    copy: {
      summary: state.value.copy.summary,
      title: state.value.copy.title,
      updated: state.value.copy.updated,
      version: state.value.copy.version,
    },
    hold: state.value.hold,
  });

  return await input.resolve();
};

export const termsGate: Handle = async ({ event, resolve }) =>
  await evaluateTermsGate({
    onHold: (state) => {
      event.locals.termsHold = state;
    },
    request: event.request,
    resolve: async () => await resolve(event),
    routeId: event.route.id,
    session: event.locals.session,
  });
