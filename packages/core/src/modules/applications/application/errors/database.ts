import { Data } from "effect";

export type ApplicationDatabaseReason =
  | "authorize"
  | "bulk_review"
  | "compare_applications"
  | "expire_offers"
  | "posting_takedown"
  | "record_interview"
  | "change_interview"
  | "decide_interview_reschedule"
  | "record_interview_attendance"
  | "cancel_interview"
  | "submit_application"
  | "read_application"
  | "read_applications"
  | "answer_offer"
  | "save_review"
  | "send_offer"
  | "withdraw_application"
  | "confirm_interview"
  | "compare_offers"
  | "read_document"
  | "load_application_form"
  | "read_offer"
  | "read_account_key"
  | "read_your_applications"
  | "read_your_documents"
  | "read_your_offers"
  | "record_uploaded_file"
  | "request_interview_time"
  | "withdraw_offer"
  | "save_application_draft"
  | "discard_application_draft"
  | "read_application_drafts"
  | "preview_application"
  | "decide_offer_extension"
  | "read_offer_context"
  | "read_offer_document"
  | "offer_reminders"
  | "reissue_offer"
  | "request_offer_extension"
  | "run_offer_deadline_jobs";

export class ApplicationDatabaseError extends Data.TaggedError(
  "ApplicationDatabaseError"
)<{
  readonly cause?: unknown;
  readonly reason: ApplicationDatabaseReason;
  readonly transient: true;
}> {}

export const applicationDatabaseError = (
  reason: ApplicationDatabaseReason,
  cause?: unknown
) => new ApplicationDatabaseError({ cause, reason, transient: true });
