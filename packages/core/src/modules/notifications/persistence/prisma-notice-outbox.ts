import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import { noticeContentOf } from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";

type NoticeClient = Pick<Database, "job" | "notification">;

export const appendNoticeOutbox = async (
  client: NoticeClient,
  input: { availableAt?: Date; payload: NoticeOutboxPayload }
) => {
  const recipientId = toBigIntId(input.payload.recipientUserId);
  const slug = input.payload.dedupeKey ?? randomUUID();

  const existing = await client.notification.findUnique({
    select: { id: true, slug: true },
    where: { slug },
  });

  if (existing !== null) {
    const existingJob = await client.job.findUnique({
      select: { id: true },
      where: { idempotencyKey: `notification:${existing.slug}` },
    });

    return { id: String(existingJob?.id ?? existing.id) };
  }

  const content = noticeContentOf({
    template: input.payload.template,
    variables: input.payload.variables,
  });

  const notification = await client.notification.create({
    data: {
      body: content.body,
      notificationType: content.notificationType,
      recipientId: recipientId ?? 0n,
      slug,
      subjectSlug: input.payload.relatedId,
      subjectType: input.payload.relatedType,
      title: content.title,
    },
    select: { id: true, slug: true },
  });

  const job = await client.job.create({
    data: {
      idempotencyKey: `notification:${notification.slug}`,
      jobType: "email_notification",
      nextAttemptAt: input.availableAt ?? new Date(),
      payload: {
        recipientEmail: input.payload.recipientEmail,
        template: input.payload.template,
        variables: input.payload.variables,
      },
      status: "pending",
      subjectId: notification.id,
      subjectSlug: notification.slug,
      subjectType: "notification",
    },
    select: { id: true },
  });

  return { id: String(job.id) };
};
