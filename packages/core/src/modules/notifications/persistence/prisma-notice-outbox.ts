import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import {
  isMessageNoticeTemplate,
  messageEmailEnabledFromSetting,
  messageEmailSettingKey,
  noticeContentOf,
} from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";
import { Option, Schema } from "effect";

type NoticeClient = Pick<Database, "job" | "notification" | "systemSetting">;

const messageEmailSettingSchema = Schema.Union([
  Schema.Boolean,
  Schema.String,
  Schema.Null,
]);

export const appendNoticeOutbox = async (
  client: NoticeClient,
  input: { availableAt?: Date; payload: NoticeOutboxPayload }
) => {
  const recipientId = toBigIntId(input.payload.recipientUserId);
  const slug = input.payload.dedupeKey ?? randomUUID();

  const content = noticeContentOf({
    template: input.payload.template,
    variables: input.payload.variables,
  });

  const existing = await client.notification.upsert({
    create: {
      body: content.body,
      notificationType: content.notificationType,
      recipientId: recipientId ?? 0n,
      slug,
      subjectSlug: input.payload.relatedId,
      subjectType: input.payload.relatedType,
      title: content.title,
    },
    select: { id: true, slug: true },
    update: {},
    where: { slug },
  });

  if (isMessageNoticeTemplate(input.payload.template)) {
    const setting = await client.systemSetting.findUnique({
      select: { settingValue: true },
      where: { settingKey: messageEmailSettingKey },
    });

    const decoded =
      setting === null
        ? Option.none()
        : Schema.decodeUnknownOption(messageEmailSettingSchema)(
            setting.settingValue
          );

    if (
      Option.isSome(decoded) &&
      !messageEmailEnabledFromSetting(decoded.value)
    ) {
      return { id: String(existing.id) };
    }
  }

  const job = await client.job.upsert({
    create: {
      idempotencyKey: `notification:${existing.slug}`,
      jobType: "email_notification",
      nextAttemptAt: input.availableAt ?? new Date(),
      payload: {
        recipientEmail: input.payload.recipientEmail,
        template: input.payload.template,
        variables: input.payload.variables,
      },
      status: "pending",
      subjectId: existing.id,
      subjectSlug: existing.slug,
      subjectType: "notification",
    },
    select: { id: true },
    update: {},
    where: { idempotencyKey: `notification:${existing.slug}` },
  });

  return { id: String(job.id) };
};
