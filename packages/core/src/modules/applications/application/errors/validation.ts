import { Data } from "effect";

export type ApplicationValidationReason =
  | "consent_required"
  | "sharing_acknowledgment_required"
  | "documents_required"
  | "requirement_document_missing"
  | "branch_required"
  | "cover_note_too_long"
  | "review_status_invalid"
  | "interview_time_invalid"
  | "interview_duration_invalid"
  | "interview_title_too_long"
  | "interview_instructions_too_long"
  | "interview_mode_detail_invalid"
  | "interview_attendance_outcome_invalid"
  | "interview_alternative_time_invalid"
  | "offer_deadline_future_required"
  | "offer_branch_invalid"
  | "offer_pdf_invalid"
  | "offer_extension_deadline_invalid"
  | "offer_alternate_branch_consent_required"
  | "reason_too_short"
  | "offer_acceptance_acknowledgment_required"
  | "reason_too_long"
  | "cutoff_time_invalid"
  | "offer_compare_limit"
  | "upload_file_name_missing"
  | "upload_file_empty"
  | "resume_too_large"
  | "endorsement_too_large"
  | "student_record_missing"
  | "resume_document_missing"
  | "endorsement_document_missing"
  | "document_not_owned"
  | "employer_account_invalid"
  | "offer_compare_unavailable"
  | "application_compare_limit"
  | "application_compare_unavailable"
  | "bulk_review_empty"
  | "bulk_review_status_invalid";

export class ApplicationValidationError extends Data.TaggedError(
  "ApplicationValidationError"
)<{
  readonly reason: ApplicationValidationReason;
  readonly transient: false;
}> {}

export const applicationValidationError = (
  reason: ApplicationValidationReason
) => new ApplicationValidationError({ reason, transient: false });
