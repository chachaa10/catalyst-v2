import { getRequestEvent } from "$app/server";
import { appRouter } from "@catalyst-v2/core/transport/orpc";
import type { AppRouterClient } from "@catalyst-v2/core/transport/orpc";
import { createRouterClient } from "@orpc/server";

import { createContext } from "../context";

if (typeof window !== "undefined") {
  throw new TypeError("This file should only be imported on the server.");
}

const serverClient: AppRouterClient = createRouterClient(appRouter, {
  context: () => {
    const event = getRequestEvent();
    return createContext({
      headers: event.request.headers,
      session: event.locals.session,
    });
  },
});

// oRPC's SvelteKit SSR setup loads this from hooks.server.ts so #lib/orpc.ts can
// reuse the in-process server client during SSR and fall back to HTTP in the browser.
globalThis.$client = serverClient;
