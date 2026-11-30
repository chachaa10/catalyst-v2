import type { AppRouterClient } from "@catalyst-v2/core/transport/orpc";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

export const link = new RPCLink({
  fetch(url, options) {
    return fetch(url, {
      ...options,
      credentials: "include",
    });
  },
  url: () => {
    if (typeof window === "undefined") {
      throw new TypeError("This link is not allowed on the server side.");
    }

    return `${window.location.origin}/rpc`;
  },
});

export const client: AppRouterClient =
  globalThis.$client ?? createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
