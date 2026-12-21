import type { NoticeMailerContract } from "@core/modules/notifications/application/ports/notice-mailer";
import { NoticeMailer } from "@core/modules/notifications/application/ports/notice-mailer";
import {
  defaultResiliencePolicy,
  withPortResilience,
} from "@core/shared/resilience";
import type { ResiliencePolicy } from "@core/shared/resilience";
import { Context, Layer } from "effect";

import { notificationUnavailableError } from "./notification-errors";

const timedOut = () =>
  notificationUnavailableError({
    reason: "mail_delivery_failed",
    transient: true,
  });

export const resilientNoticeMailer = (
  base: NoticeMailerContract,
  policy: ResiliencePolicy = defaultResiliencePolicy
) =>
  ({
    send: (message, options) =>
      withPortResilience(base.send(message, options), {
        onTimeout: timedOut,
        policy,
      }),
  }) satisfies NoticeMailerContract;

export const resilientNoticeMailerLayer = (
  base: Layer.Layer<NoticeMailer>,
  policy: ResiliencePolicy = defaultResiliencePolicy
) =>
  base.pipe(
    Layer.flatMap((context) => {
      const service = Context.get(context, NoticeMailer);

      return Layer.succeed(
        NoticeMailer,
        NoticeMailer.of(resilientNoticeMailer(service, policy))
      );
    })
  );
