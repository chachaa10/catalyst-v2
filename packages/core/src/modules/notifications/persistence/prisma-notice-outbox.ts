import type { Database } from "@catalyst-v2/db";

import type { NoticeOutboxPayload } from "../domain/notification";
import { notificationOutboxType } from "../domain/notification";

/** The outbox table, or a transaction client that holds it. */
export type NoticeClient = Pick<Database, "outboxEvent">;

/**
 * Append one notice outbox row.
 * A business module calls this inside the transaction that holds the decision,
 * so the decision and the notice commit together.
 */
export const appendNoticeOutbox = async (
  client: NoticeClient,
  input: { availableAt?: Date; payload: NoticeOutboxPayload }
): Promise<{ id: string }> => {
  const row = await client.outboxEvent.create({
    data: {
      availableAt: input.availableAt ?? new Date(),
      payload: { ...input.payload } as never,
      type: notificationOutboxType,
    },
    select: { id: true },
  });
  return row;
};
