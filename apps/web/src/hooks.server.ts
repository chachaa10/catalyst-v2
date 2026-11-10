import { building, dev } from "$app/env";
import { sequence } from "@sveltejs/kit/hooks";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";

import "./lib/orpc.server";
import { createAuthMiddleware } from "evlog/better-auth";
import { createFsDrain } from "evlog/fs";
import { createEvlogHooks } from "evlog/sveltekit";

import { auth } from "./services";

const { handle: evlogHandle, handleError } = createEvlogHooks({
  drain: dev ? createFsDrain() : undefined,
});

const identifyUser = createAuthMiddleware(auth, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});

const evlogAuthHandle: Handle = async ({ event, resolve }) => {
  await identifyUser(
    event.locals.log,
    event.request.headers,
    event.url.pathname
  );
  return resolve(event);
};

const authHandle: Handle = async ({ event, resolve }) => {
  const authInstance = auth;

  return svelteKitHandler({
    auth: authInstance,
    building,
    event,
    resolve,
  });
};

export const handle = sequence(evlogHandle, evlogAuthHandle, authHandle);
export { handleError };
