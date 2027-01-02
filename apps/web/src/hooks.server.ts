import { building, dev } from "$app/env";
import {
  CONCURRENCY_LIMITS,
  RATE_LIMITS,
  acquireConcurrencySlot,
  consumeRateLimit,
  releaseConcurrencySlot,
} from "@catalyst-v2/core/database";
import { databaseError } from "@catalyst-v2/core/shared/errors";
import { sequence } from "@sveltejs/kit/hooks";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { Effect } from "effect";
import { initLogger } from "evlog";
import type { LoggerConfig } from "evlog";
import { identifyUser } from "evlog/better-auth";
import { createEvlogHooks } from "evlog/sveltekit";

import {
  concurrencyKey,
  rateLimitHeaders,
  rateLimitKey,
  rateLimitKindFor,
  tooManyRequests,
} from "./lib/rate-limit.server";
import { runServerEffect } from "./lib/server/effect-result.server";
import {
  describeRequest,
  describeResponse,
  redactStringRecord,
} from "./lib/server/evlog-capture.server";
import { createDevDrain } from "./lib/server/evlog-dev-print.server";
import {
  resolveRequestSession,
  withRequestIdentity,
} from "./lib/server/request-identity.server";
import { applySecurityHeaders } from "./lib/server/security-headers.server";
import { termsGate } from "./lib/server/terms-gate.server";
import { workspaceGuard } from "./lib/server/workspace-guard.server";
import { settle } from "./lib/settle.ts";
import { auth, db } from "./services";

const loggerConfig: LoggerConfig = {
  env: { service: "catalyst-v2-web" },
  silent: dev,
};

if (dev) {
  loggerConfig.drain = createDevDrain();
}

initLogger(loggerConfig);

const { handle: evlogHandle, handleError } = createEvlogHooks({
  redact: true,
});

const evlogKitHandle: Handle = async ({ event, resolve }) => {
  const input: Parameters<typeof evlogHandle>[0] = {
    event: {
      locals: event.locals,
      request: event.request,
      url: event.url,
    },
    resolve: async () => await resolve(event),
  };

  if (event.platform !== undefined) {
    input.event.platform = event.platform;
  }

  return await evlogHandle(input);
};

const payloadHandle: Handle = async ({ event, resolve }) => {
  const requestPayload = describeRequest(event.request, dev);
  const response = await resolve(event);

  const contentType = response.headers.get("content-type") ?? "";
  const includeBody = dev && !contentType.startsWith("text/html");

  const captured = await settle(
    async () =>
      await Promise.all([
        requestPayload,
        describeResponse(response, includeBody),
      ])
  );

  if (captured.ok) {
    const [request, responseMetadata] = captured.value;
    event.locals.log.set({
      params: redactStringRecord(event.params),
      query: redactStringRecord(Object.fromEntries(event.url.searchParams)),
      request,
      response: responseMetadata,
      route: event.route.id,
    });
  }

  return response;
};

const evlogAuthHandle: Handle = async ({ event, resolve }) => {
  event.locals.session = null;
  event.locals.termsHold = null;

  if (!event.url.pathname.startsWith("/api/auth")) {
    const startedAt = Date.now();
    const cookieHeader = event.request.headers.get("cookie");
    const hasAuthCookie = cookieHeader?.includes("better-auth.") ?? false;

    const session = hasAuthCookie
      ? await resolveRequestSession(
          event.request.headers,
          async () =>
            await auth.api.getSession({ headers: event.request.headers })
        ).catch(() => null)
      : null;

    event.locals.session = session;

    const identified =
      session !== null &&
      identifyUser(event.locals.log, session, { maskEmail: true });

    event.locals.log.set({
      auth: { identified, resolvedIn: Date.now() - startedAt },
    });
  }

  return await resolve(event);
};

const authHandle: Handle = async ({ event, resolve }) => {
  const authInstance = auth;

  return await svelteKitHandler({
    auth: authInstance,
    building,
    event,
    resolve,
  });
};

const securityHeadersHandle: Handle = async ({ event, resolve }) =>
  applySecurityHeaders(await resolve(event), dev);

const rateLimitHandle: Handle = async ({ event, resolve }) => {
  const action =
    [...event.url.searchParams.keys()]
      .find((key) => key.startsWith("/"))
      ?.slice(1) ?? null;

  const kind = rateLimitKindFor({
    action,
    contentType: event.request.headers.get("content-type"),
    method: event.request.method,
    pathname: event.url.pathname,
  });

  if (kind === null) {
    return await resolve(event);
  }

  const clientAddress = await Effect.runPromise(
    Effect.match(
      Effect.try(() => event.getClientAddress()),
      {
        onFailure: () => "unknown",
        onSuccess: (value) => value,
      }
    )
  );

  const rule = RATE_LIMITS[kind];
  const key = rateLimitKey(kind, event.locals.session, clientAddress);

  const consumed = await runServerEffect(
    Effect.tryPromise({
      catch: (error) =>
        databaseError(
          error instanceof Error
            ? error.message
            : "Could not check the rate limit."
        ),
      try: async () => await consumeRateLimit(db, key, rule),
    })
  );

  if (!consumed.ok) {
    event.locals.log.set({ rateLimit: { error: true, kind } });
    event.locals.log.error(
      consumed.error instanceof Error
        ? consumed.error
        : new Error(String(consumed.error))
    );

    if (kind === "auth") {
      return new Response("Service unavailable.", {
        headers: {
          "cache-control": "private, no-store",
          "content-type": "text/plain; charset=utf-8",
        },
        status: 503,
      });
    }

    return await resolve(event);
  }

  const state = consumed.value;

  event.locals.log.set({
    rateLimit: {
      allowed: state.allowed,
      kind,
      limit: state.limit,
      remaining: state.remaining,
    },
  });

  if (!state.allowed) {
    event.locals.log.setLevel("warn");

    return tooManyRequests(state);
  }

  event.setHeaders(rateLimitHeaders(state));

  if (kind !== "upload" && kind !== "export") {
    return await resolve(event);
  }

  const acquired = await runServerEffect(
    Effect.tryPromise({
      catch: (error) =>
        databaseError(
          error instanceof Error
            ? error.message
            : "Could not check concurrent work."
        ),
      try: async () =>
        await acquireConcurrencySlot(
          db,
          concurrencyKey(kind, key),
          CONCURRENCY_LIMITS[kind]
        ),
    })
  );

  if (!acquired.ok) {
    event.locals.log.set({ concurrency: { error: true, kind } });
    event.locals.log.error(
      acquired.error instanceof Error
        ? acquired.error
        : new Error(String(acquired.error))
    );

    return new Response("Service unavailable.", {
      headers: {
        "cache-control": "private, no-store",
        "content-type": "text/plain; charset=utf-8",
      },
      status: 503,
    });
  }

  const lease = acquired.value;

  if (lease === null) {
    const now = Date.now();
    const limit = CONCURRENCY_LIMITS[kind];

    event.locals.log.setLevel("warn");

    return tooManyRequests({
      allowed: false,
      count: limit.max,
      limit: limit.max,
      remaining: 0,
      resetAt: now + limit.leaseMs,
      retryAfter: Math.ceil(limit.leaseMs / 1000),
    });
  }

  try {
    return await resolve(event);
  } finally {
    await settle(async () => {
      await releaseConcurrencySlot(db, lease);
    });
  }
};

const identityHandle: Handle = async ({ event, resolve }) =>
  await withRequestIdentity(async () => await resolve(event));

export const handle = sequence(
  identityHandle,
  securityHeadersHandle,
  evlogKitHandle,
  payloadHandle,
  evlogAuthHandle,
  authHandle,
  rateLimitHandle,
  workspaceGuard,
  termsGate
);

export { handleError };
