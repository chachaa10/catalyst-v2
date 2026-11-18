import type { Database } from "@catalyst-v2/db";
import { Effect } from "effect";

import type { NotificationsRepositoryShape } from "../application/ports/notifications-repository";

export const createPrismaNotificationsRepository = (
  _db: Database
): NotificationsRepositoryShape => ({
  ping: () => Effect.succeed("ok"),
});
