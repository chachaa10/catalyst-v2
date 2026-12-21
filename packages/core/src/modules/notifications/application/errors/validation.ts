import { Data } from "effect";

export type NotificationValidationReason =
  | "attachment_limit"
  | "attachment_mime_invalid"
  | "attachment_name_missing"
  | "attachment_storage_key_invalid"
  | "attachment_checksum_invalid"
  | "attachment_empty"
  | "attachment_too_large"
  | "message_too_long"
  | "message_required"
  | "notice_recipient_invalid"
  | "student_record_missing"
  | "staff_record_missing"
  | "record_missing"
  | "conversation_missing"
  | "announcement_missing";

export class NotificationValidationError extends Data.TaggedError(
  "NotificationValidationError"
)<{
  readonly reason: NotificationValidationReason;
  readonly transient: false;
}> {}

export const notificationValidationError = (
  reason: NotificationValidationReason
) => new NotificationValidationError({ reason, transient: false });
