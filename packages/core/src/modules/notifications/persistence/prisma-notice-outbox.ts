import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import type { NotificationType } from "@catalyst-v2/db/generated";
import type { NoticeOutboxPayload } from "@core/modules/notifications/domain/notification";
import {
  renderNoticeBody,
  renderNoticeSubject,
} from "@core/modules/notifications/domain/notification";
import { toBigIntId } from "@core/shared/keys";

export type NoticeClient = Pick<Database, "job" | "notification">;

const notificationTypes = {
  admin_company_submission: "company_verification",
  admin_data_request: "correction_request",
  admin_expiry_warning: "deadline",
  admin_membership_request: "employer_claim",
  student_announcement: "announcement",
  student_clearance_cleared: "document_review",
  student_clearance_returned: "document_review",
  student_narrative_accepted: "document_review",
  student_narrative_returned: "document_review",
  student_offer_expired: "offer",
  student_war_recorded: "weekly_report_review",
  student_war_returned: "weekly_report_review",
} as const satisfies Record<string, NotificationType>;

const notificationTypeFor = (template: string) =>
  Object.entries(notificationTypes).find(([key]) => key === template)?.[1] ??
  "new_message";

export const appendNoticeOutbox = async (
  client: NoticeClient,
  input: { availableAt?: Date; payload: NoticeOutboxPayload }
) => {
  const recipientId = toBigIntId(input.payload.recipientUserId);
  const slug = randomUUID();

  const notification = await client.notification.create({
    data: {
      body: renderNoticeBody(input.payload.template, input.payload.variables),
      notificationType: notificationTypeFor(input.payload.template),
      recipientId: recipientId ?? 0n,
      slug,
      subjectSlug: input.payload.relatedId,
      subjectType: input.payload.relatedType,
      title: renderNoticeSubject(
        input.payload.template,
        input.payload.variables
      ),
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
