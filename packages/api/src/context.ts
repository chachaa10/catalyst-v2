import type { Session } from "@catalyst-v2/auth";
import type { Database } from "@catalyst-v2/db";

export interface Context {
  session: Session | null;
  db: Database;
}
