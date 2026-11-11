import { building, dev } from "$app/env";
import { consumeRateLimit, RATE_LIMITS } from "@catalyst-v2/db";
import { sequence } from "@sveltejs/kit/hooks";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { identifyUser } from "evlog/better-auth";
import { createFsDrain } from "evlog/fs";
import { createEvlogHooks } from "evlog/sveltekit";

import {
  rateLimitHeaders,
  rateLimitKey,
  rateLimitKindFor,
  tooManyRequests,
} from "./lib/rate-limit.server";
import "./lib/orpc.server";
import { auth, db } from "./services";

const { handle: evlogHandle, handleError } = createEvlogHooks({
  drain: dev ? createFsDrain() : undefined,
});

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

  let clientAddress = "unknown";
  try {
    clientAddress = event.getClientAddress();
  } catch {
    clientAddress = "unknown";
  }

  const rule = RATE_LIMITS[kind];
  const key = rateLimitKey(kind, event.locals.session, clientAddress);

  try {
    const state = await consumeRateLimit(db, key, rule);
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
  } catch (error) {
    event.locals.log.set({ rateLimit: { error: true, kind } });
    event.locals.log.error(
      error instanceof Error ? error : new Error(String(error))
    );
  }

  return resolve(event);
};

export const handle = sequence(
  evlogHandle,
  evlogAuthHandle,
  authHandle,
  rateLimitHandle
);
export { handleError };
