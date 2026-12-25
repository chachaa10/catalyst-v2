import {
  adminNoticeTemplates,
  queueAdminNotice,
  queueRepresentativeNotice,
  queueStudentNotice,
  representativeNoticeTemplates,
  studentNoticeTemplates,
} from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { VerificationNoticeEvent } from "./ports/verification-workflow-repository";
import type { VerificationDatabaseReason } from "./verification-errors";
import { verificationDatabaseError } from "./verification-errors";

const queueOne = (event: VerificationNoticeEvent) => {
  const recipient = {
    email: event.recipient.email,
    userId: event.recipient.id,
  };

  const common = {
    recipient,
    relatedId: event.relatedId,
    relatedType: event.relatedType,
    variables: event.variables ?? { body: event.body, title: event.title },
  };

  const keyed =
    event.dedupeKey === undefined
      ? common
      : { ...common, dedupeKey: event.dedupeKey };

  if (event.recipient.role === "student") {
    if (event.kind === "interview_cancelled") {
      return queueStudentNotice({
        ...keyed,
        template: studentNoticeTemplates.interviewCancelled,
      });
    }

    return queueStudentNotice({
      ...keyed,
      template:
        event.external === true
          ? studentNoticeTemplates.externalHostNotice
          : studentNoticeTemplates.verificationNotice,
    });
  }

  if (event.recipient.role === "company_representative") {
    return queueRepresentativeNotice({
      ...keyed,
      template: representativeNoticeTemplates.verificationNotice,
    });
  }

  return queueAdminNotice({
    ...keyed,
    template: adminNoticeTemplates.verificationNotice,
  });
};

export const queueVerificationNotices = (
  events: readonly VerificationNoticeEvent[],
  reason: VerificationDatabaseReason
) =>
  Effect.forEach(
    events,
    (event) =>
      queueOne(event).pipe(
        Effect.mapError((cause) => verificationDatabaseError(reason, cause))
      ),
    { discard: true }
  );
