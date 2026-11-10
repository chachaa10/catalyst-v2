import { getActor } from "@catalyst-v2/core/identity";
import type { Context as ApiContext } from "@catalyst-v2/core/transport/orpc";

import { runtime } from "./lib/server/runtime.server";
import { auth, db } from "./services";

export interface CreateContextOptions {
  headers: Headers;
}

export const createContext = async ({
  headers,
}: CreateContextOptions): Promise<ApiContext> => {
  const session = await auth.api.getSession({ headers });
  const actor = session
    ? await runtime.runPromise(getActor({ userId: session.user.id }))
    : null;

  return {
    actor,
    db,
    session,
  };
};

export type Context = Awaited<ReturnType<typeof createContext>>;
