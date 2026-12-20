import { Effect } from "effect";

import { relayDueNotices } from "./relay-notices";

export type { NoticeSendResult } from "./relay-notices";

export const sendQueuedNotices = Effect.fn("notifications.sendQueuedNotices")(
  function* sendQueuedNotices(input: { limit?: number; now: Date }) {
    return yield* relayDueNotices(input);
  }
);
