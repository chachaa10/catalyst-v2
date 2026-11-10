import type { Session } from "@catalyst-v2/auth";
import type { Database } from "@catalyst-v2/db";

export type Context = {
  session: Session | null;
  db: Database;
};
