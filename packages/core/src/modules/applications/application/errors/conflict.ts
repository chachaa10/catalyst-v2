import { Data } from "effect";

export type ApplicationConflictReason =
  | "company_unavailable"
  | "company_suspended"
  | "company_unverified"
  | "company_vacant"
  | "evidence_restricted"
  | "posting_not_open"
  | "posting_archived"
  | "posting_taken_down"
  | "application_deadline_passed"
  | "company_review_missing"
  | "company_review_open"
  | "company_review_rejected"
  | "company_review_returned"
  | "membership_inactive"
  | "representative_review_missing"
  | "representative_review_open"
  | "representative_review_rejected"
  | "representative_review_returned"
  | "offer_already_issued"
  | "offer_extension_already_pending"
  | "offer_extension_not_pending"
  | "offer_reissue_invalid"
  | "file_not_ready_for_sharing"
  | "file_not_ready_for_download"
  | "ongoing_placement_exists"
  | "enrollment_required"
  | "posting_program_mismatch"
  | "posting_year_level_too_low"
  | "application_already_open"
  | "reapply_not_allowed"
  | "application_offer_transition_invalid"
  | "application_offer_already_open"
  | "application_interview_transition_invalid"
  | "application_review_transition_invalid"
  | "application_compare_posting_mismatch"
  | "application_not_withdrawable"
  | "offer_expired"
  | "offer_not_open"
  | "offer_no_longer_open"
  | "application_no_longer_open"
  | "program_required_hours_missing"
  | "offer_already_answered"
  | "application_shortlist_transition_invalid"
  | "application_not_active"
  | "interview_not_scheduled"
  | "interview_attendance_already_confirmed"
  | "interview_cancelled"
  | "interview_not_active"
  | "interview_reschedule_already_requested"
  | "interview_reschedule_not_pending"
  | "interview_reschedule_alternative_unavailable"
  | "interview_attendance_already_recorded";

export class ApplicationConflictError extends Data.TaggedError(
  "ApplicationConflictError"
)<{
  readonly reason: ApplicationConflictReason;
  readonly requiredYearLevel?: number | undefined;
  readonly transient: false;
}> {}

export const applicationConflictError = (
  reason: ApplicationConflictReason,
  requiredYearLevel?: number
) =>
  new ApplicationConflictError({
    reason,
    requiredYearLevel,
    transient: false,
  });
