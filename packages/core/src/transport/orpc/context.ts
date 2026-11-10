import type { Session } from "@catalyst-v2/auth";
import type { Database } from "@catalyst-v2/db";

import type { Actor } from "../../shared/actor";

export interface Context {
  actor: Actor | null;
  db: Database;
  session: Session | null;
}
