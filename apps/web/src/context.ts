import type { Context as ApiContext } from "@catalyst-v2/api/context";

import { db, auth } from "./services";

export interface CreateContextOptions {
  headers: Headers;
}

export async function createContext({
  headers,
}: CreateContextOptions): Promise<ApiContext> {
  const session = await auth.api.getSession({ headers });
  return {
    db,
    session,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
