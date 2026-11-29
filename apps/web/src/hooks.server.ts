import { building, dev } from "$app/env";
import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import { sequence } from "@sveltejs/kit/hooks";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { Effect } from "effect";
import { initLogger } from "evlog";
import { identifyUser } from "evlog/better-auth";
import { createEvlogHooks } from "evlog/sveltekit";

import {
  rateLimitHeaders,
  rateLimitKey,
  rateLimitKindFor,
  tooManyRequests,
} from "./lib/rate-limit.server";
import { runServerEffect } from "./lib/server/effect-result.server";
import {
  describeRequest,
  describeResponse,
} from "./lib/server/evlog-capture.server";
import { createDevDrain } from "./lib/server/evlog-dev-print.server";
import { runtime } from "./lib/server/runtime.server";
import { termsGate } from "./lib/server/terms-gate.server";
import { settle } from "./lib/settle.ts";
import "./lib/orpc.server";
import { auth, db } from "./services";

// SvelteKit loads `evlog` as an external server dependency, so the
// `__EVLOG_CONFIG__` define from `evlog/vite` never applies and the service
// name falls back to "app". Set the app identity here instead.
//
// In dev the built-in one-line print is off, because `createDevDrain` prints
// the payload as an indented block instead. Production keeps the JSON line.
initLogger({
  drain: dev ? createDevDrain() : undefined,
  env: { service: "catalyst-v2-web" },
  silent: dev,
});

const { handle: evlogHandle, handleError } = createEvlogHooks({
  // Masks emails, tokens, card numbers, and the other PII patterns on every
  // string of the wide event, including a captured payload.
  redact: true,
});

/**
 * Add the request and response to the wide event. Every route keeps metadata.
 * The API routes also keep a redacted, clipped payload.
 */
const payloadHandle: Handle = async ({ event, resolve }) => {
  const { pathname } = event.url;
  // Start the request read before the route handler takes the body.
  const requestPayload = describeRequest(event.request, pathname);
  const response = await resolve(event);
  const captured = await settle(() =>
    Promise.all([requestPayload, describeResponse(response, pathname)])
  );

  // A capture fault must never change the response.
  if (captured.ok) {
    const [request, responseMetadata] = captured.value;
    event.locals.log.set({ request, response: responseMetadata });
  }

  return response;
};

const evlogAuthHandle: Handle = async ({ event, resolve }) => {
  event.locals.session = null;

  if (!event.url.pathname.startsWith("/api/auth")) {
    const startedAt = Date.now();
    const session = await auth.api
      .getSession({ headers: event.request.headers })
      .catch(() => null);

    event.locals.session = session;
    const identified =
      session !== null &&
      identifyUser(event.locals.log, session, { maskEmail: true });

    event.locals.log.set({
      auth: { identified, resolvedIn: Date.now() - startedAt },
    });
  }

  return resolve(event);
};

const authHandle: Handle = ({ event, resolve }) => {
  const authInstance = auth;

  return svelteKitHandler({
    auth: authInstance,
    building,
    event,
    resolve,
  });
};

const rateLimitHandle: Handle = async ({ event, resolve }) => {
  const kind = rateLimitKindFor(event.url.pathname);
  if (kind === null) {
    return resolve(event);
  }

  const clientAddress = await runtime.runPromise(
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
      catch: (error) => error,
      try: () => consumeRateLimit(db, key, rule),
    })
  );

  if (!consumed.ok) {
    event.locals.log.set({ rateLimit: { error: true, kind } });
    event.locals.log.error(
      consumed.error instanceof Error
        ? consumed.error
        : new Error(String(consumed.error))
    );
    return resolve(event);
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

  return resolve(event);
};

export const handle = sequence(
  evlogHandle,
  payloadHandle,
  evlogAuthHandle,
  authHandle,
  rateLimitHandle,
  termsGate
);
export { handleError };
