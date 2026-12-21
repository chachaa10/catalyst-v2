import { Data } from "effect";

export type NotificationDatabaseReason =
  | "authorize"
  | "read_notice_queue"
  | "close_notice_event"
  | "create_notice"
  | "queue_notice"
  | "count_failed_notices"
  | "read_notices"
  | "mark_notices_read"
  | "record_notice_delivery"
  | "resend_notice"
  | "count_unread_notices"
  | "read_notifications"
  | "mark_notification_read"
  | "mark_notifications_read"
  | "check_notification_record"
  | "read_conversations"
  | "read_conversation"
  | "mark_conversation_read"
  | "read_messages"
  | "check_conversation_record"
  | "read_conversation_records"
  | "check_existing_conversation"
  | "start_conversation"
  | "send_message"
  | "send_question"
  | "read_attachment";

export class NotificationDatabaseError extends Data.TaggedError(
  "NotificationDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: NotificationDatabaseReason;
  readonly transient: true;
}> {}

export const notificationDatabaseError = (
  reason: NotificationDatabaseReason,
  cause?: unknown
) => new NotificationDatabaseError({ cause, reason, transient: true });
