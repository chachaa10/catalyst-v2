import type { Session } from "@catalyst-v2/auth";
import { getActor } from "@catalyst-v2/core/identity";
import type { Context as ApiContext } from "@catalyst-v2/core/transport/orpc";

import { runtime } from "./lib/server/runtime.server";
import { auth, db } from "./services";

export interface CreateContextOptions {
  headers: Headers;
  session?: Session | null;
}

export const createContext = async ({
  headers,
  session: currentSession,
}: CreateContextOptions): Promise<ApiContext> => {
  const session =
    currentSession === undefined
      ? await auth.api.getSession({ headers })
      : currentSession;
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
