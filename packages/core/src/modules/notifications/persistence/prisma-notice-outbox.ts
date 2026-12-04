import type { Database } from "@catalyst-v2/db";
import type { Prisma } from "@catalyst-v2/db/generated";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import { notificationOutboxType } from "@core/modules/notifications/domain/notification";

export type NoticeClient = Pick<Database, "outboxEvent">;

export const appendNoticeOutbox = async (
  client: NoticeClient,
  input: { availableAt?: Date; payload: NoticeOutboxPayload }
) => {
  const row = await client.outboxEvent.create({
    data: {
      availableAt: input.availableAt ?? new Date(),
      payload: { ...input.payload } satisfies Prisma.InputJsonValue,
      type: notificationOutboxType,
    },
    select: { id: true },
  });

  return row;
};
