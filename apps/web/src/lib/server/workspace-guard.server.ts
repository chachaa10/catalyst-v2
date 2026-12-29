import type { ActionResult } from "$app/forms";
import { getActor } from "@catalyst-v2/core/identity";
import type { Handle } from "@sveltejs/kit/hooks";

import { runServerEffect } from "./effect-result.server";
import {
  accessForRouteId,
  canonicalRouteId,
  decisionFor,
  noStoreHeaders,
} from "./role-guard";

const graduateReads = new Set([
  "records",
  "placement",
  "requirements",
  "journal",
  "time-records",
  "war",
  "narrative",
  "documents",
  "files",
  "security",
  "requests",
  "concerns",
  "data-requests",
  "notifications",
  "inbox",
  "applications",
  "offers",
  "authority",
]);

const graduateActions = new Set([
  "security",
  "data-requests",
  "concerns",
  "notifications",
]);

const graduateRoute = (route: string, method: string, url: URL) => {
  const area = route.split("/")[2] ?? "";

  if (method === "GET" || method === "HEAD") {
    return graduateReads.has(area);
  }

  if (method !== "POST") {
    return false;
  }

  if (area === "requests") {
    const action = [...url.searchParams.keys()].find((key) =>
      key.startsWith("/")
    );

    return (
      action === "/createConcern" ||
      action === "/createCorrection" ||
      action === "/withdraw"
    );
  }

  return graduateActions.has(area);
};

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

  const limited = loaded.ok && loaded.value?.graduated === true;
  const route = canonicalRouteId(event.route.id ?? "");

  if (limited && route === "/student" && event.request.method === "GET") {
    return redirectTo("/student/records");
  }

  if (
    decision.kind === "forbidden" ||
    (limited && !graduateRoute(route, event.request.method, event.url))
  ) {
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
